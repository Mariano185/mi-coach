// Cargar el Trac: un toque por ítem, sin inventar valores ni perder lo que ya había.
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirApp, avanzar } from "../test/app";
import { crearServidor, type Servidor } from "../test/servidor";

const HOY = "2026-12-29";
const AYER = "2026-12-28";
const vacio = {
  fatiga_pierna: null,
  fatiga_empuje: null,
  fatiga_traccion: null,
  sueno: null,
  recuperacion: null,
  motivacion: null,
  tecnica: null,
};
let servidor: Servidor;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-29T18:00:00-03:00"));
  servidor = crearServidor();
  // jsdom no tiene <dialog> modal.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const abrirTrac = (fecha = HOY) => abrirApp(`/programa?hoja=trac:${fecha}`);
const item = (nombre: string) => within(screen.getByRole("group", { name: nombre }));
const elegir = (nombre: string, n: number) =>
  fireEvent.click(item(nombre).getByRole("button", { name: new RegExp(`^${n},`) }));
const elegido = (nombre: string) =>
  item(nombre).queryByRole("button", { pressed: true })?.textContent ?? null;
const botonGuardar = () => screen.getByRole("button", { name: /^Guardar Trac/ }) as HTMLButtonElement;
const cambiarFecha = async (fecha: string) => {
  fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: fecha } });
  await avanzar(200);
};

describe("la hoja del Trac", () => {
  it("un toque elige y dice qué significa; lo que no se toca queda sin registrar", async () => {
    await abrirTrac();
    elegir("Sueño", 4);
    expect(item("Sueño").getByText("Dormí bien")).toBeTruthy();
    fireEvent.click(botonGuardar());
    await avanzar(500);
    expect(servidor.trac.get(HOY)).toEqual({ ...vacio, fecha: HOY, sueno: 4 });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("tocar de nuevo el mismo valor lo deja sin registrar", async () => {
    servidor.trac.set(HOY, { ...vacio, fecha: HOY, sueno: 4, tecnica: 5 });
    await abrirTrac();
    expect(elegido("Sueño")).toBe("4");
    elegir("Sueño", 4);
    expect(elegido("Sueño")).toBeNull();
    fireEvent.click(botonGuardar());
    await avanzar(500);
    expect(servidor.trac.get(HOY)).toEqual({ ...vacio, fecha: HOY, tecnica: 5 });
  });

  it("sin nada elegido no deja crear un Trac vacío", async () => {
    await abrirTrac();
    expect(botonGuardar().disabled).toBe(true);
  });

  it("al cambiar la fecha muestra lo de esa fecha y no arrastra lo elegido", async () => {
    servidor.trac.set(AYER, { ...vacio, fecha: AYER, motivacion: 2 });
    await abrirTrac();
    elegir("Sueño", 4);
    await cambiarFecha(AYER);
    expect(elegido("Motivación")).toBe("2");
    expect(elegido("Sueño")).toBeNull();
    elegir("Motivación", 3);
    fireEvent.click(botonGuardar());
    await avanzar(500);
    expect(servidor.trac.get(AYER)).toEqual({ ...vacio, fecha: AYER, motivacion: 3 });
    expect(servidor.trac.has(HOY)).toBe(false);
  });

  it("si falla avisa, no se cierra y conserva lo elegido", async () => {
    await abrirTrac();
    elegir("Motivación", 2);
    servidor.conexion = false;
    fireEvent.click(botonGuardar());
    await avanzar(500);
    expect(screen.getByText(/No se guardó/)).toBeTruthy();
    expect(elegido("Motivación")).toBe("2");
    servidor.conexion = true;
    fireEvent.click(botonGuardar());
    await avanzar(500);
    expect(servidor.trac.get(HOY)?.motivacion).toBe(2);
  });

  it("si no pudo leer lo que había, no deja guardar encima", async () => {
    servidor.trac.set(AYER, { ...vacio, fecha: AYER, sueno: 1 });
    await abrirTrac();
    servidor.conexion = false;
    await cambiarFecha(AYER);
    expect(botonGuardar().disabled).toBe(true);
    servidor.conexion = true;
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reintentar" }));
    await avanzar(200);
    expect(elegido("Sueño")).toBe("1");
  });

  it("la ruta vieja abre la hoja con su fecha", async () => {
    servidor.trac.set(AYER, { ...vacio, fecha: AYER, tecnica: 5 });
    await abrirApp(`/trac?fecha=${AYER}&returnTo=/programs`);
    expect(window.location.pathname).toBe("/programa/semanas/1");
    expect(elegido("Técnica")).toBe("5");
  });
});
