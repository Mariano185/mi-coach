// La pantalla del día: adónde lleva el botón y qué se guarda al corregir la sesión.
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirApp, avanzar, campo, enfocar, soltar, teclear } from "../test/app";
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

const hacer = (...ids: number[]) => {
  for (const s of servidor.series.filter((x) => ids.includes(x.id))) {
    Object.assign(s, { real_peso: 100, real_reps: 5, real_rpe: 8, hecha: 1 });
  }
};
const enlace = (nombre: string | RegExp) =>
  screen.getByRole("link", { name: nombre }).getAttribute("href");

describe("el botón principal", () => {
  it("empieza el día", async () => {
    await abrirApp(RUTAS.dia);
    expect(enlace("Empezar el día")).toBe(RUTAS.banca);
  });

  it("sigue en el próximo ejercicio con series sin hacer", async () => {
    hacer(1, 2, 3);
    await abrirApp(RUTAS.dia);
    expect(enlace("Seguir con Remo")).toBe(RUTAS.remo);
  });

  it("con todo hecho lleva al resumen", async () => {
    hacer(1, 2, 3, 4);
    await abrirApp(RUTAS.dia);
    expect(enlace("Ver el resumen")).toBe(RUTAS.resumen);
  });
});

describe("fecha y horas", () => {
  beforeEach(() => {
    servidor.dia = { fecha: "2026-12-28", hora_inicio: "18:05:42", hora_fin: "19:10:03" };
  });

  it("abrir el día y pasar por los campos no guarda nada", async () => {
    await abrirApp(RUTAS.dia);
    expect(campo("Inicio").value).toBe("18:05");
    for (const c of ["Fecha", "Inicio", "Fin"]) {
      enfocar(c);
      soltar();
    }
    await avanzar(500);
    expect(servidor.cambiosDelDia).toEqual([]);
  });

  it("un día sin fecha muestra el campo vacío y no lo fecha", async () => {
    servidor.dia = {};
    await abrirApp(RUTAS.dia);
    expect(campo("Fecha").value).toBe("");
    enfocar("Fecha");
    soltar();
    await avanzar(500);
    expect(servidor.cambiosDelDia).toEqual([]);
  });

  it("corregir un campo guarda solo ese, al salir", async () => {
    await abrirApp(RUTAS.dia);
    enfocar("Inicio");
    teclear("Inicio", "17:50");
    await avanzar(500);
    expect(servidor.cambiosDelDia).toEqual([]);
    soltar();
    await avanzar(500);
    expect(servidor.cambiosDelDia).toEqual([{ hora_inicio: "17:50" }]);
    expect(campo("Inicio").value).toBe("17:50");
  });

  it("una fecha a medio escribir no borra la que había", async () => {
    await abrirApp(RUTAS.dia);
    enfocar("Fecha");
    teclear("Fecha", "");
    Object.defineProperty(campo("Fecha"), "validity", { value: { badInput: true } });
    soltar();
    await avanzar(500);
    expect(servidor.cambiosDelDia).toEqual([]);
    expect(campo("Fecha").value).toBe("2026-12-28");
  });

  it("si falla avisa y conserva lo escrito", async () => {
    await abrirApp(RUTAS.dia);
    servidor.conexion = false;
    enfocar("Fin");
    teclear("Fin", "19:30");
    soltar();
    await avanzar(500);
    expect(screen.getByText(/No se guardó el cambio/)).toBeTruthy();
    expect(campo("Fin").value).toBe("19:30");
  });
});

describe("el Trac", () => {
  const abierta = () => new URLSearchParams(window.location.search).get("hoja");

  it("se abre en la fecha del día", async () => {
    servidor.dia = { fecha: "2026-12-28" };
    servidor.trac.set("2026-12-28", { sueno: 3 });
    await abrirApp(RUTAS.dia);
    fireEvent.click(screen.getByRole("button", { name: "Corregir el Trac de este día" }));
    await avanzar(100);
    expect(abierta()).toBe("trac:2026-12-28");
  });

  it("o en la de hoy si el día no tiene", async () => {
    await abrirApp(RUTAS.dia);
    fireEvent.click(screen.getByRole("button", { name: "Cargar el Trac de hoy" }));
    await avanzar(100);
    expect(abierta()).toBe("trac:2026-12-29");
  });
});
