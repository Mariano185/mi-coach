// Lo que se baja solo para entrenar sin señal: todo, sin repetir, y sin taponar la conexión.
import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirApp, avanzar } from "../test/app";
import { crearServidor, type Servidor } from "../test/servidor";
import type { ProgramDayDetail } from "../types";

// La banca está cuatro veces en el día: un pedido por aparición, uno solo de su historia.
const REPETIDOS = [21, 22, 23];
const DEL_PROGRAMA = [
  "/api/program/weeks/1",
  "/api/program/weeks/1/volumen",
  "/api/program/days/2",
  "/api/program/exercises/11",
  "/api/program/exercises/12",
  ...REPETIDOS.map((id) => `/api/program/exercises/${id}`),
  "/api/coach/progresion/1?dias=3650",
  "/api/coach/progresion/2?dias=3650",
];

describe("precarga del programa", () => {
  let servidor: Servidor;
  let pedidas: string[];
  let juntas: number;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-29T18:00:00-03:00") });
    servidor = crearServidor();
    pedidas = [];
    juntas = 0;
    let vivas = 0;
    const contestar = globalThis.fetch;
    // Cada lectura tarda: así se ve cuántas están en viaje a la vez.
    vi.stubGlobal("fetch", async (url: string, opciones?: RequestInit) => {
      if (!DEL_PROGRAMA.includes(url)) return contestar(url, opciones);
      pedidas.push(url);
      juntas = Math.max(juntas, ++vivas);
      await new Promise((listo) => setTimeout(listo, 100));
      vivas--;
      const repetido = REPETIDOS.some((id) => url.endsWith(`/exercises/${id}`));
      const respuesta = await contestar(repetido ? "/api/program/exercises/11" : url, opciones);
      if (url !== "/api/program/days/2") return respuesta;
      const dia = (await respuesta.json()) as ProgramDayDetail;
      const banca = dia.exercises[0];
      return Response.json({ ...dia, exercises: [...dia.exercises, ...REPETIDOS.map((id) => ({ ...banca, id }))] });
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // Nutrición no lee nada del programa: todo lo que se pide es de la precarga.
  const abrir = () => abrirApp("/nutricion");

  it("baja la semana entera, cada cosa una vez, con hasta cuatro pedidos a la vez", async () => {
    await abrir();
    await avanzar(1000);
    expect([...pedidas].sort()).toEqual([...DEL_PROGRAMA].sort());
    expect(juntas).toBe(4);
  });

  it("si la señal va y viene no baja todo de nuevo; a los diez minutos sí", async () => {
    await abrir();
    await avanzar(1000);
    const cortarYVolver = async () => {
      servidor.conexion = false;
      fireEvent(window, new Event("offline"));
      await avanzar(200);
      servidor.conexion = true;
      fireEvent(window, new Event("online"));
      await avanzar(1500);
    };

    await cortarYVolver();
    expect(pedidas).toHaveLength(DEL_PROGRAMA.length);

    await avanzar(10 * 60_000);
    await cortarYVolver();
    expect(pedidas).toHaveLength(2 * DEL_PROGRAMA.length);
  });

  it("si se corta a mitad de camino, al volver baja solo lo que faltaba", async () => {
    await abrir();
    await avanzar(100); // la semana ya llegó y el día está en viaje
    servidor.conexion = false;
    fireEvent(window, new Event("offline"));
    await avanzar(500);
    expect(pedidas[pedidas.length - 1]).toBe("/api/program/days/2");

    servidor.conexion = true;
    fireEvent(window, new Event("online"));
    await avanzar(2000);
    expect([...pedidas].sort()).toEqual([...DEL_PROGRAMA, "/api/program/days/2"].sort());
  });
});
