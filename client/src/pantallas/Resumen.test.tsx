// Cierre del día: qué se muestra y cuándo se guardan las notas para el coach.
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirApp, avanzar, campo, enfocar, escribir, PESO, REPS, soltar, teclear } from "../test/app";
import { crearServidor, RUTAS, type Servidor } from "../test/servidor";

const NOTAS = "Contale al coach cómo fue";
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

const hacer = (n: number) => {
  for (const s of servidor.series.slice(0, n)) {
    Object.assign(s, { real_peso: 100, real_reps: 5, real_rpe: 8, hecha: 1 });
  }
};
const cifra = (nombre: string) =>
  screen.getByText(nombre, { selector: "dt" }).nextElementSibling!.textContent;

describe("resumen del día", () => {
  it("con el día completo muestra las cuentas del server y los Récords", async () => {
    hacer(4);
    servidor.records = [{ exercise_id: 1, nombre: "Banca", e1rm: 123.5, anterior: 120 }];
    await abrirApp(RUTAS.resumen);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Tres blancas");
    expect(cifra("Movidos")).toBe("5.230kg");
    expect(cifra("Series")).toBe("4de 4");
    expect(cifra("Duración")).toBe("62min");
    expect(screen.getByRole("listitem").textContent).toContain("El anterior era 120 kg");
  });

  it("un día incompleto se muestra como tal", async () => {
    hacer(3);
    await abrirApp(RUTAS.resumen);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Día a medias");
    expect(cifra("Series")).toBe("3de 4");
  });

  it("con series sin enviar las cuenta, pero no da los kilos por buenos", async () => {
    hacer(3);
    servidor.congelarLecturas();
    await abrirApp(RUTAS.remo);
    servidor.conexion = false;
    await escribir(PESO, "60");
    await escribir(REPS, "8");
    await abrirApp(RUTAS.resumen);
    expect(cifra("Series")).toBe("4de 4");
    expect(cifra("Movidos")).toBe("—kg");
    expect(screen.getByText(/guardadas solo en el teléfono/)).toBeTruthy();
  });
});

describe("notas del atleta", () => {
  it("se guardan al salir del campo", async () => {
    await abrirApp(RUTAS.resumen);
    enfocar(NOTAS);
    teclear(NOTAS, "Me molestó el hombro");
    await avanzar(1_000);
    expect(servidor.cambiosDelDia).toEqual([]);
    soltar();
    await avanzar(500);
    expect(servidor.cambiosDelDia).toEqual([{ notas_atleta: "Me molestó el hombro" }]);
  });

  it("si no se pudieron guardar avisa y no se pierde lo escrito", async () => {
    await abrirApp(RUTAS.resumen);
    servidor.conexion = false;
    enfocar(NOTAS);
    teclear(NOTAS, "Me molestó el hombro");
    soltar();
    await avanzar(500);
    expect(screen.getByText(/No se guardaron tus notas/)).toBeTruthy();
    expect(campo(NOTAS).value).toBe("Me molestó el hombro");
  });
});
