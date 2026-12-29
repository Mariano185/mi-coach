// Cuerpo: qué se muestra con pocos registros, y que cargar o corregir no pierda nada.
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirApp, avanzar, cambiarVisibilidad, campo, teclear, tocar } from "../../test/app";
import { crearServidor, type Servidor } from "../../test/servidor";
import type { RegistroCorporal } from "../../types";

const HOY = "2026-12-29";
let servidor: Servidor;

const registro = (fecha: string, peso_kg: number, mas: Partial<RegistroCorporal> = {}) =>
  ({ fecha, peso_kg, brazo_cm: null, pierna_cm: null, abdomen_cm: null, notas: null, ...mas }) as RegistroCorporal;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-29T18:00:00-03:00"));
  servidor = crearServidor();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const texto = () => document.querySelector(".pagina")?.textContent ?? "";
const perimetro = (nombre: string) =>
  screen.getByText(nombre, { selector: ".perimetros span" }).closest("li")?.textContent ?? "";

describe("la pantalla de Cuerpo", () => {
  it("sin registros dice cómo empezar y muestra el protocolo de cada perímetro", async () => {
    await abrirApp("/cuerpo");
    expect(texto()).toContain("Todavía no hay registros");
    expect(texto()).toContain("Tocá Registrar para cargar el primero");
    expect(perimetro("Brazo")).toBe(
      "BrazoSin medirBrazo derecho flexionado y contraído, en el punto más grueso del bíceps."
    );
    expect(screen.queryByRole("slider")).toBeNull();
  });

  it("con uno solo muestra el peso y dice que es la primera medición", async () => {
    servidor.cuerpo = [registro("2026-12-28", 84.2, { brazo_cm: 38 })];
    servidor.tendenciaPeso = [{ fecha: "2026-12-28", peso_kg: 84.2, promedio_movil_7d: 84.2 }];
    await abrirApp("/cuerpo");
    expect(texto()).toContain("84,2 kg");
    expect(texto()).toContain("Promedio de 7 registros: 84,2 kg.");
    expect(perimetro("Brazo")).toContain("38 cmlun 28 dic, primera medición");
  });

  it("cada perímetro se compara con su medición anterior, no con el registro anterior", async () => {
    servidor.cuerpo = [
      registro("2026-12-01", 84, { brazo_cm: 37.7, abdomen_cm: 85 }),
      registro("2026-12-15", 84, { abdomen_cm: 85 }),
      registro("2026-12-22", 84, { brazo_cm: 38 }),
      registro("2026-12-28", 84),
    ];
    await abrirApp("/cuerpo");
    expect(perimetro("Brazo")).toContain("38 cmmar 22 dic, +0,3 cm");
    expect(perimetro("Abdomen")).toContain("85 cmmar 15 dic, sin cambio");
    expect(perimetro("Pierna")).toContain("Sin medir");
  });

  it("el período elegido cambia lo que entra en el gráfico; el promedio es el del server", async () => {
    servidor.cuerpo = [registro("2026-11-10", 82), registro("2026-12-28", 84)];
    servidor.tendenciaPeso = [
      { fecha: "2026-11-10", peso_kg: 82, promedio_movil_7d: 82.4 },
      { fecha: "2026-12-28", peso_kg: 84, promedio_movil_7d: 83.1 },
    ];
    await abrirApp("/cuerpo");
    const grafico = () => screen.getByRole("slider", { name: "Peso por fecha" });
    expect(grafico().getAttribute("aria-valuemax")).toBe("2");
    expect(grafico().getAttribute("aria-valuetext")).toBe("lun 28 dic: 84 kg, promedio 83,1");
    expect(texto()).toContain("83,1 kg, +0,7 desde el mar 10 nov.");
    tocar("30 días");
    expect(grafico().getAttribute("aria-valuemax")).toBe("1");
  });
});

const PESO = "Peso, kg";
const abrirHoja = (fecha = HOY) => abrirApp(`/cuerpo?hoja=cuerpo:${fecha}`);
const cambiarFecha = async (fecha: string) => {
  fireEvent.change(campo("Fecha"), { target: { value: fecha } });
  await avanzar(100);
};
const COMPLETO = registro("2026-12-20", 84.25, {
  brazo_cm: 38.1, pierna_cm: 60.8, abdomen_cm: 84.8, notas: "en ayunas",
});

describe("cargar un registro", () => {
  it("alcanza con el peso y acepta coma decimal", async () => {
    await abrirHoja();
    teclear(PESO, "84,3");
    tocar("Guardar registro");
    await avanzar(500);
    expect(servidor.cuerpo).toEqual([registro(HOY, 84.3)]);
    expect(texto()).toContain("84,3 kg");
  });

  it("sin peso, o con un valor que no vale, avisa y no guarda", async () => {
    await abrirHoja();
    const aviso = () => document.querySelector(".hoja .falla")?.textContent;
    teclear("Brazo, cm", "38");
    tocar("Guardar registro");
    expect(aviso()).toBe("Cargá el peso: es lo único obligatorio.");
    teclear(PESO, "84");
    teclear("Brazo, cm", "3800");
    tocar("Guardar registro");
    await avanzar(500);
    expect(aviso()).toBe("Revisá los valores marcados en rojo.");
    expect(servidor.cuerpo).toEqual([]);
  });

  it("corregir el peso conserva los perímetros y las notas", async () => {
    servidor.cuerpo = [COMPLETO];
    await abrirHoja("2026-12-20");
    expect(campo("Pierna, cm").value).toBe("60,8");
    teclear(PESO, "84,1");
    tocar("Guardar corrección");
    await avanzar(500);
    expect(servidor.cuerpo).toEqual([{ ...COMPLETO, peso_kg: 84.1 }]);
  });

  it("vaciar un perímetro lo borra, y los demás quedan", async () => {
    servidor.cuerpo = [COMPLETO];
    await abrirHoja("2026-12-20");
    teclear("Brazo, cm", "");
    tocar("Guardar corrección");
    await avanzar(500);
    expect(servidor.cuerpo).toEqual([{ ...COMPLETO, brazo_cm: null }]);
  });

  it("al cambiar de fecha trae lo de esa fecha y deja lo escrito para la otra", async () => {
    servidor.cuerpo = [COMPLETO];
    await abrirHoja();
    teclear(PESO, "90");
    teclear("Brazo, cm", "3800");
    await cambiarFecha("2026-12-20");
    expect(campo(PESO).value).toBe("84,25");
    expect(campo("Brazo, cm").value).toBe("38,1");
    await cambiarFecha("2026-12-19");
    expect(campo(PESO).value).toBe("");
    expect(campo("Notas, opcional").value).toBe("");
  });

  it("una lectura nueva en segundo plano no pisa lo que se está escribiendo", async () => {
    servidor.cuerpo = [COMPLETO];
    await abrirHoja("2026-12-20");
    teclear(PESO, "83,9");
    teclear("Notas, opcional", "después de comer");
    servidor.cuerpo = [{ ...COMPLETO, peso_kg: 90, notas: "otra", pierna_cm: 61 }];
    await avanzar(10_000);
    cambiarVisibilidad("visible");
    fireEvent(window, new Event("focus"));
    await avanzar(300);
    expect(campo(PESO).value).toBe("83,9");
    expect(campo("Notas, opcional").value).toBe("después de comer");
    expect(campo("Pierna, cm").value).toBe("61"); // lo que no se tocó sí se actualiza
  });

  it("si falla avisa y conserva lo escrito; sin haber leído no deja guardar", async () => {
    await abrirHoja();
    servidor.conexion = false;
    teclear(PESO, "84");
    tocar("Guardar registro");
    await avanzar(500);
    expect(within(screen.getByRole("dialog")).getByRole("alert").textContent).toMatch(/^No se guardó/);
    expect(campo(PESO).value).toBe("84");
    await abrirHoja();
    expect((screen.getByRole("button", { name: "Guardar registro" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
