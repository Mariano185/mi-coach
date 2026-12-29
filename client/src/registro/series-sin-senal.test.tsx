// La pantalla de ejercicio montada, con la red simulada y el reloj controlado. Cubre lo que
// puede hacer perder series o fecharlas mal (ADR 0004).
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirApp, avanzar, cambiarVisibilidad, campo } from "../test/app";
import { crearServidor, RUTAS, type Servidor } from "../test/servidor";

let servidor: Servidor;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-29T18:00:00-03:00"));
  servidor = crearServidor();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function escribir(nombre: string, valor: string) {
  fireEvent.focus(campo(nombre));
  fireEvent.change(campo(nombre), { target: { value: valor } });
  fireEvent.blur(campo(nombre));
  await avanzar(500);
}
const hora = (iso?: string) => new Date(iso!).toTimeString().slice(0, 5);
const enviado = () => servidor.pedidos.map(({ set_id, body: { cargada_en: _, ...v } }) => ({ set_id, ...v }));

async function volverLaConexion() {
  servidor.conexion = true;
  fireEvent(window, new Event("online"));
  await avanzar(100);
}

describe("con señal", () => {
  it("guarda la serie con el momento en que se cargó y muestra el e1RM del server", async () => {
    await abrirApp(RUTAS.banca);
    await escribir("Peso serie 1", "102,5");
    await escribir("Reps serie 1", "5");
    await escribir("RPE serie 1", "8");

    expect(enviado()).toEqual([
      { set_id: 1, real_peso: 102.5 },
      { set_id: 1, real_reps: 5 },
      { set_id: 1, real_rpe: 8 },
    ]);
    expect(servidor.pedidos[0].body.cargada_en).toBe("2026-12-29T21:00:00.050Z");
    expect(screen.getByLabelText("e1RM serie 1").textContent).toContain("126");
    expect(screen.getByText("Guardado")).toBeTruthy();
  });
});

describe("sin señal", () => {
  it("lo cargado sobrevive a cerrar la app y se envía en orden, cada cambio con su momento", async () => {
    servidor.congelarLecturas();
    await abrirApp(RUTAS.banca);
    servidor.conexion = false;

    await escribir("Peso serie 1", "100");
    await escribir("Reps serie 1", "5");
    vi.setSystemTime(new Date("2026-12-29T18:07:00-03:00"));
    await escribir("Peso serie 2", "100");
    await escribir("Reps serie 2", "4");

    expect(screen.getByText("En el teléfono")).toBeTruthy();
    expect(screen.getByLabelText("e1RM serie 1").textContent).not.toMatch(/\d{3}/);

    // Se cierra la app y se abre al día siguiente, todavía sin señal.
    vi.setSystemTime(new Date("2026-12-30T09:00:00-03:00"));
    await abrirApp(RUTAS.banca);
    expect(campo("Peso serie 1").value).toBe("100");
    expect(campo("Reps serie 2").value).toBe("4");

    servidor.cache = null;
    servidor.pedidos.length = 0;
    await volverLaConexion();

    expect(enviado()).toEqual([
      { set_id: 1, real_peso: 100 },
      { set_id: 1, real_reps: 5 },
      { set_id: 2, real_peso: 100 },
      { set_id: 2, real_reps: 4 },
    ]);
    expect(servidor.pedidos.map((p) => p.body.cargada_en!.slice(0, 10))).toEqual(Array(4).fill("2026-12-29"));
    expect(servidor.pedidos.map((p) => hora(p.body.cargada_en))).toEqual(["18:00", "18:00", "18:07", "18:07"]);
    expect(screen.getByText("Guardado")).toBeTruthy();
  });

  it("al volver a abrir la app con señal se envía solo", async () => {
    await abrirApp(RUTAS.banca);
    servidor.conexion = false;
    await escribir("Peso serie 1", "100");

    servidor.conexion = true;
    servidor.pedidos.length = 0;
    await abrirApp("/programa/semanas/1"); // ni siquiera hace falta entrar al ejercicio
    expect(enviado()).toEqual([{ set_id: 1, real_peso: 100 }]);
  });

  it("al volver a primer plano se envía solo", async () => {
    await abrirApp(RUTAS.banca);
    servidor.conexion = false;
    await escribir("Peso serie 1", "100");
    cambiarVisibilidad("hidden");

    servidor.conexion = true;
    servidor.pedidos.length = 0;
    cambiarVisibilidad("visible");
    await avanzar(100);
    expect(enviado()).toEqual([{ set_id: 1, real_peso: 100 }]);
  });

  it("el avance del día y de la semana cuenta lo que está solo en el teléfono", async () => {
    servidor.congelarLecturas();
    await abrirApp(RUTAS.banca);
    servidor.conexion = false;
    await escribir("Peso serie 1", "100");
    await escribir("Reps serie 1", "5");

    await abrirApp(RUTAS.dia);
    expect(within(screen.getByRole("button", { name: /Banca/ })).getByText(/1\/3/)).toBeTruthy();
    expect((document.querySelector('input[type="date"]') as HTMLInputElement).value).toBe("2026-12-29");

    await abrirApp(RUTAS.semana);
    expect(within(screen.getByRole("button", { name: /Día 1/ })).getByText(/1\/4/)).toBeTruthy();
  });

  it("una serie ya guardada se sigue viendo aunque el cache tenga una lectura anterior", async () => {
    servidor.congelarLecturas();
    await abrirApp(RUTAS.banca);
    await escribir("Peso serie 1", "100");
    await escribir("Reps serie 1", "5");
    await escribir("RPE serie 1", "8");

    servidor.conexion = false;
    await abrirApp(RUTAS.banca);
    expect(campo("Reps serie 1").value).toBe("5");
    expect(screen.getByLabelText("e1RM serie 1").textContent).toContain("123.5");
    expect(screen.getByText("Guardado")).toBeTruthy();
  });

  it("si otro la corrigió después, vale la lectura nueva", async () => {
    await abrirApp(RUTAS.banca);
    await escribir("Peso serie 1", "100");
    vi.setSystemTime(new Date("2026-12-29T20:00:00-03:00"));
    servidor.series[0].real_peso = 90;
    await abrirApp(RUTAS.banca);
    expect(campo("Peso serie 1").value).toBe("90");
  });
});

describe("cuando el server no la acepta o no contesta", () => {
  it("una serie que ya no existe sale de la cola, se avisa cuál fue y no frena a las demás", async () => {
    servidor.respuestas.set(1, { status: 404, error: "serie no encontrada" });
    await abrirApp(RUTAS.banca);
    servidor.conexion = false;
    await escribir("Peso serie 1", "100");
    await escribir("Peso serie 2", "95");
    servidor.pedidos.length = 0;
    await volverLaConexion();

    expect(enviado()).toEqual([
      { set_id: 1, real_peso: 100 },
      { set_id: 2, real_peso: 95 },
    ]);
    const aviso = screen.getByText(/No se pudo guardar/);
    expect(aviso.textContent).toMatch(/Banca, serie 1.*100 kg.*serie no encontrada/);

    // Sigue ahí al reabrir, hasta que se descarta.
    await abrirApp(RUTAS.dia);
    expect(screen.getByText(/No se pudo guardar/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Entendido" }));
    expect(screen.queryByText(/No se pudo guardar/)).toBeNull();
    await abrirApp(RUTAS.dia);
    expect(screen.queryByText(/No se pudo guardar/)).toBeNull();
  });

  it("un envío que no contesta se corta solo y no traba la cola", async () => {
    servidor.respuestas.set(1, "cuelga");
    await abrirApp(RUTAS.banca);
    await escribir("Peso serie 1", "100");
    servidor.respuestas.clear();
    servidor.pedidos.length = 0;

    await avanzar(60_000);
    expect(enviado()).toEqual([{ set_id: 1, real_peso: 100 }]);
    expect(screen.getByText("Guardado")).toBeTruthy();
  });

  it.each([
    ["error del server", { status: 500, error: "se rompió" }],
    ["sesión vencida", { status: 401, error: "no autenticado" }],
    ["demasiados pedidos", { status: 429, error: "esperá" }],
    ["un 404 que no es nuestro", { status: 404 }],
    ["portal de WiFi", "portal"],
    ["no contesta nunca", "cuelga"],
  ] as const)("%s: queda en el teléfono, en orden, y se envía después", async (_, respuesta) => {
    vi.spyOn(console, "error").mockImplementation(() => {}); // jsdom no navega al login
    servidor.respuestas.set(1, respuesta);
    await abrirApp(RUTAS.banca);
    await escribir("Peso serie 1", "100");
    await escribir("Peso serie 2", "95");
    await avanzar(12_000);
    expect(servidor.pedidos.every((p) => p.set_id === 1)).toBe(true);
    expect(screen.queryByText(/No se pudo guardar/)).toBeNull();

    servidor.respuestas.clear();
    servidor.pedidos.length = 0;
    await abrirApp(RUTAS.banca);
    await avanzar(1_000);
    expect(enviado()).toEqual([
      { set_id: 1, real_peso: 100 },
      { set_id: 2, real_peso: 95 },
    ]);
  });
});
