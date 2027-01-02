// Historial de un básico: qué sesiones cuentan, cuál es la mejor y cómo se recorre el gráfico.
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirApp, avanzar } from "../test/app";
import { crearServidor, type Servidor } from "../test/servidor";
import type { BasicE1rm } from "../types";

let servidor: Servidor;
const serie = (peso_kg: number, reps: number, rpe: number, e1rm: number) => ({
  peso_kg, reps, rpe, e1rm, e1rm_confianza: rpe >= 7 ? ("alta" as const) : ("baja" as const),
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-29T18:00:00-03:00"));
  servidor = crearServidor();
  servidor.basicos = [
    { exercise_id: 1, nombre: "Banca", mejor_e1rm: 120, mejor_fecha: "2026-12-15", actual_e1rm: 118, ultima_fecha: "2026-12-27",
      ultimas_sesiones: [
        { fecha: "2026-12-08", e1rm: 120 },
        { fecha: "2026-12-15", e1rm: 120 },
        { fecha: "2026-12-27", e1rm: 118 },
      ],
    },
    { exercise_id: 3, nombre: "Peso muerto", mejor_e1rm: null, mejor_fecha: null, actual_e1rm: null, ultima_fecha: null, ultimas_sesiones: [] },
  ];
  servidor.sesiones = [
    { fecha: "2026-12-08", series: [serie(100, 5, 8, 120), serie(90, 5, 8, 108)] },
    { fecha: "2026-12-15", series: [serie(102.5, 4, 8, 120)] },
    { fecha: "2026-12-20", series: [serie(110, 3, 6, 130)] },
    { fecha: "2026-12-27", series: [serie(110, 3, 6, 130), serie(100, 4, 7.5, 118)] },
  ];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const grafico = () => screen.getByRole("slider", { name: "e1RM por sesión" });
const elegido = () => grafico().getAttribute("aria-valuetext");

describe("el historial de un básico", () => {
  it("se abre desde su tarjeta, y un básico sin datos lo dice", async () => {
    await abrirApp("/hoy");
    expect(screen.getByText(/Sin datos\. Cargá una serie a RPE 7 o más/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Banca.*Mejor: 120 kg, hace 14 días/ }));
    await avanzar(100);
    expect(screen.getByRole("dialog", { name: "Banca" })).toBeTruthy();
  });

  it("su tarjeta dibuja las últimas sesiones que da el resumen, sin bajar la historia completa", async () => {
    await abrirApp("/hoy");
    const tarjeta = screen.getByRole("button", { name: /Banca/ });
    expect(tarjeta.querySelector(".linea-chica path")!.getAttribute("d")!.match(/[ML]/g)).toHaveLength(3);
  });

  it("la tarjeta se ve igual con una lectura guardada por una versión que no traía las sesiones", async () => {
    servidor.basicos = servidor.basicos.map(({ ultimas_sesiones: _, ...b }) => b as BasicE1rm);
    await abrirApp("/hoy");
    expect(screen.getByRole("button", { name: /Banca.*Mejor: 120 kg/ })).toBeTruthy();
  });

  it("la tabla tiene la mejor serie de confianza alta de cada sesión, y marca una sola mejor", async () => {
    await abrirApp("/hoy?hoja=basico:1");
    const filas = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    // La del 20 fue toda a RPE 6: no cuenta. Si se igualó, la mejor es la más reciente.
    expect(filas.map((f) => f.textContent)).toEqual([
      "dom 27 dic100 kg × 4 a RPE 7,5118",
      "mar 15 dic102,5 kg × 4 a RPE 8120Mejor",
      "mar 8 dic100 kg × 5 a RPE 8120",
    ]);
  });

  it("el gráfico arranca en la última sesión y se recorre con las flechas", async () => {
    await abrirApp("/hoy?hoja=basico:1");
    expect(elegido()).toBe("dom 27 dic: 118 kg, 100 kg × 4 a RPE 7,5");
    fireEvent.keyDown(grafico(), { key: "ArrowLeft" });
    expect(elegido()).toBe("mar 15 dic: 120 kg, 102,5 kg × 4 a RPE 8, tu mejor marca");
    fireEvent.keyDown(grafico(), { key: "Home" });
    fireEvent.keyDown(grafico(), { key: "ArrowLeft" });
    expect(elegido()).toBe("mar 8 dic: 120 kg, 100 kg × 5 a RPE 8");
  });

  it("al tocar el gráfico queda elegida la sesión más cercana", async () => {
    await abrirApp("/hoy?hoja=basico:1");
    fireEvent.pointerDown(grafico(), { clientX: 45 });
    fireEvent.pointerLeave(grafico());
    expect(elegido()).toMatch(/^mar 8 dic/);
  });

  it("si ninguna serie llegó a RPE 7, lo explica", async () => {
    servidor.sesiones = [servidor.sesiones[2]];
    await abrirApp("/hoy?hoja=basico:1");
    expect(screen.getByText(/Todavía no hay series a RPE 7 o más/)).toBeTruthy();
  });

  it("con una dirección rota no se queda cargando", async () => {
    await abrirApp("/hoy?hoja=basico:abc");
    expect(screen.getByText("Ese ejercicio no está en la lista.")).toBeTruthy();
  });
});
