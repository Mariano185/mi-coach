// Nutrición: un día sin carga no es 0, y lo de una fecha nunca aparece en otra.
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirApp, avanzar, campo, teclear, tocar } from "../../test/app";
import { crearServidor, type Servidor } from "../../test/servidor";
import type { IngestaDiaria, ObjetivoNutricional, PasosDiarios } from "../../types";

const HOY = "2026-12-29";
const AYER = "2026-12-28";
let servidor: Servidor;

const ingesta = (fecha: string, kcal: number, mas: Partial<IngestaDiaria> = {}) =>
  ({ fecha, kcal, proteina_g: 170, carbohidratos_g: 300, grasas_g: 70, comentario: null, ...mas }) as IngestaDiaria;
const OBJETIVO: ObjetivoNutricional = {
  week_id: 1, kcal: 2500, proteina_g: 180, carbohidratos_g: 290, grasas_g: 70,
  nota: "**Mantené** la proteína", pautado_en: "2026-12-20",
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-29T18:00:00-03:00"));
  servidor = crearServidor();
  servidor.objetivo = OBJETIVO;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const enLaTira = (nombre: RegExp) =>
  within(screen.getByRole("group", { name: "Elegir día" })).getByRole("button", { name: nombre });
const texto = () => document.querySelector(".pagina")?.textContent ?? "";

describe("la pantalla de Nutrición", () => {
  it("un día sin ingesta dice que no está cargado, y no entra en el promedio", async () => {
    servidor.ingesta.set(AYER, ingesta(AYER, 2400));
    servidor.ingesta.set("2026-12-26", ingesta("2026-12-26", 2600));
    // Ni hoy, que suele estar a medias, ni lo de hace más de siete días.
    servidor.ingesta.set("2026-12-10", ingesta("2026-12-10", 9000));
    await abrirApp("/nutricion");
    expect(screen.getByText("No cargado")).toBeTruthy();
    expect(texto()).toContain("El objetivo es 2.500 kcal.");
    expect(texto()).toContain("Promedio de los últimos 7 días2.500kcal2 de 7 cargados, sin contar hoy");
    expect(enLaTira(/^Domingo 27 de diciembre: no cargado$/)).toBeTruthy();
  });

  it("pasarse del objetivo está escrito, en el día, en los macros y en la tira", async () => {
    servidor.ingesta.set(HOY, ingesta(HOY, 2650));
    await abrirApp("/nutricion");
    expect(texto()).toContain("Te pasaste del objetivo por 150.");
    expect(texto()).toContain("300 de 290 g10 g de más");
    expect(enLaTira(/^Martes 29 de diciembre: 2\.650 kcal, pasado del objetivo$/)).toBeTruthy();
  });

  it("al cambiar de fecha muestra solo lo de esa fecha, aunque el server tarde", async () => {
    servidor.ingesta.set(HOY, ingesta(HOY, 2100, { comentario: "almorcé tarde" }));
    await abrirApp("/nutricion");
    expect(texto()).toContain("almorcé tarde");
    // Fuera de la tira y sin conexión: no hay nada de esa fecha para mostrar.
    servidor.conexion = false;
    fireEvent.change(campo("Ir a otra fecha"), { target: { value: "2026-11-01" } });
    await avanzar(300);
    expect(texto()).not.toContain("2.100 kcal");
    expect(texto()).not.toContain("almorcé tarde");
    expect(texto()).toContain("No se pudo cargar este día");
  });

  it("explica que falta el objetivo o que no llegaron los pasos", async () => {
    servidor.objetivo = null;
    servidor.ingesta.set(AYER, ingesta(AYER, 2400));
    servidor.pasos.set(HOY, { pasos: 8200 } as PasosDiarios);
    await abrirApp("/nutricion");
    expect(texto()).toContain("No había un objetivo pautado para esta fecha");
    expect(texto()).toContain("Pasos diarios8.200");
    fireEvent.click(enLaTira(/^Lunes 28/));
    await avanzar(100);
    expect(texto()).toContain("Sin objetivo del coach para comparar.");
    expect(texto()).toContain("No llegaron para esta fecha.");
    expect(window.location.search).toBe(`?fecha=${AYER}`);
  });
});

const NOMBRES = ["Kcal", "Proteína, g", "Carbohidratos, g", "Grasas, g"];
const llenar = (valores: string[]) => valores.forEach((v, i) => teclear(NOMBRES[i], v));
const abrirHoja = (fecha = HOY) => abrirApp(`/nutricion?hoja=ingesta:${fecha}`);

describe("cargar la ingesta", () => {
  it("guarda los cuatro valores y el comentario, y la pantalla lo refleja", async () => {
    await abrirHoja(AYER);
    llenar(["2400", "180", "270", "66"]);
    teclear("Comentario, opcional", " cena a ojo ");
    tocar("Guardar ingesta");
    await avanzar(500);
    expect(servidor.ingesta.get(AYER)).toEqual({
      fecha: AYER, kcal: 2400, proteina_g: 180, carbohidratos_g: 270, grasas_g: 66, comentario: "cena a ojo",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(enLaTira(/^Lunes 28 de diciembre: 2\.400 kcal$/)).toBeTruthy();
  });

  it.each([["vacío", ""], ["con decimales", "2400,5"], ["negativo", "-5"], ["con letras", "dos mil"]])(
    "no guarda con un valor %s",
    async (_caso, kcal) => {
      await abrirHoja();
      llenar([kcal, "180", "270", "66"]);
      tocar("Guardar ingesta");
      await avanzar(500);
      expect(servidor.ingesta.size).toBe(0);
      expect(campo("Kcal").getAttribute("aria-invalid")).toBe("true");
      expect(document.activeElement).toBe(campo("Kcal"));
    }
  );

  it("si los macros no cierran avisa, y se puede guardar igual", async () => {
    await abrirHoja();
    llenar(["2400", "180", "270", "66"]);
    expect(screen.getByText(/Los macros suman 2\.394 kcal: cierran/)).toBeTruthy();
    teclear("Grasas, g", "660");
    expect(screen.getByText(/Los macros suman 7\.740 kcal y pusiste 2\.400/)).toBeTruthy();
    tocar("Guardar ingesta");
    await avanzar(500);
    expect(servidor.ingesta.get(HOY)?.grasas_g).toBe(660);
  });

  it("si falla el guardado avisa y conserva lo escrito", async () => {
    await abrirHoja();
    servidor.conexion = false;
    llenar(["2400", "180", "270", "66"]);
    tocar("Guardar ingesta");
    await avanzar(500);
    expect(within(screen.getByRole("dialog")).getByRole("alert").textContent).toMatch(/^No se guardó/);
    expect(campo("Kcal").value).toBe("2400");
    servidor.conexion = true;
    tocar("Guardar ingesta");
    await avanzar(500);
    expect(servidor.ingesta.get(HOY)?.kcal).toBe(2400);
  });

  it("al corregir trae lo guardado de esa fecha y no toca lo que no se cambió", async () => {
    servidor.ingesta.set(HOY, ingesta(HOY, 1000));
    servidor.ingesta.set(AYER, ingesta(AYER, 2300, { comentario: "asado" }));
    await abrirHoja(AYER);
    expect(campo("Kcal").value).toBe("2300");
    teclear("Kcal", "2350");
    tocar("Guardar corrección");
    await avanzar(500);
    expect(servidor.ingesta.get(AYER)).toMatchObject({ kcal: 2350, proteina_g: 170, comentario: "asado" });
    expect(servidor.ingesta.get(HOY)?.kcal).toBe(1000);
  });

  it("sin saber qué había en la fecha no deja guardar encima", async () => {
    servidor.conexion = false;
    await abrirHoja();
    expect(screen.getByText("No se pudo leer lo cargado en esa fecha. Hace falta conexión.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Guardar ingesta" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
