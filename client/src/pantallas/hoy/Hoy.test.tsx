// Hoy: qué día toca y adónde lleva el botón, también con series que el server todavía no tiene.
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirApp, avanzar, escribir, REPS, RPE } from "../../test/app";
import { crearServidor, RUTAS, type Servidor } from "../../test/servidor";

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

const DIA_3 = { id: 3, dia: 2, titulo: "Tirón", n_series: 4, n_series_hechas: 0, series_hechas_ids: [] };
const enlace = (nombre: string) => screen.getByRole("link", { name: nombre }).getAttribute("href");
const tocaHoy = () => screen.getByRole("link", { name: /te toca hoy/ }).getAttribute("aria-label");

describe("el Día que toca", () => {
  it("muestra la próxima serie y el botón lleva a ella", async () => {
    await abrirApp("/hoy");
    expect(screen.getByText("Serie 1 de 3: 100 kg × 5 a RPE 8")).toBeTruthy();
    expect(enlace("Empezar")).toBe(RUTAS.banca);
  });

  it("con el día completo lleva al resumen", async () => {
    for (const s of servidor.series) Object.assign(s, { real_peso: 100, real_reps: 5, hecha: 1 });
    await abrirApp("/hoy");
    expect(enlace("Ver el resumen")).toBe(RUTAS.resumen);
  });

  it("si no toca ninguno, dice que falta la semana siguiente", async () => {
    servidor.toca.day_id = null;
    await abrirApp("/hoy");
    expect(screen.getByText(/Falta que el coach arme la semana siguiente a la 1/)).toBeTruthy();
  });

  it("sin programa cargado también se puede abrir", async () => {
    servidor.toca = { fecha: "2026-12-29", week_id: null, day_id: null };
    await abrirApp("/hoy");
    expect(screen.getByText("Todavía no hay programa")).toBeTruthy();
    expect(screen.getByText("Cargar Trac")).toBeTruthy();
  });

  it("un día empezado sin señal pasa a ser el que toca", async () => {
    // El server cree que toca el 3; sin señal se empezó el 2, que estaba antes.
    servidor.otrosDias = [DIA_3];
    servidor.toca.day_id = 3;
    servidor.congelarLecturas();
    await abrirApp(RUTAS.banca);
    servidor.conexion = false;
    await escribir(REPS, "5");
    await escribir(RPE, "8");
    await abrirApp("/hoy");
    expect(tocaHoy()).toBe("Día 1, Empuje, 1 de 4 series, te toca hoy");
    expect(enlace("Seguir entrenando")).toBe(RUTAS.banca);
  });

  it("un día de otra semana empezado hoy sigue tocando mientras hay series sin enviar", async () => {
    servidor.otrosDias = [DIA_3];
    servidor.toca = { fecha: "2026-12-29", week_id: 9, day_id: 2 };
    servidor.congelarLecturas();
    await abrirApp(RUTAS.banca);
    servidor.conexion = false;
    await escribir(REPS, "5");
    await escribir(RPE, "8");
    await abrirApp("/hoy");
    expect(enlace("Seguir entrenando")).toBe(RUTAS.banca);
  });

  it("una lectura guardada ayer no deja tocando el día de ayer", async () => {
    servidor.toca = { fecha: "2026-12-28", week_id: 1, day_id: 2 };
    servidor.dia = { fecha: "2026-12-28" };
    servidor.series[0].hecha = 1;
    servidor.otrosDias = [DIA_3];
    await abrirApp("/hoy");
    await avanzar(200);
    expect(tocaHoy()).toBe("Día 2, Tirón, 0 de 4 series, te toca hoy");
  });
});
