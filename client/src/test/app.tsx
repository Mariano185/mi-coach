// Abre la app como la abre el teléfono: módulos recién cargados, sin nada en memoria. Lo único
// que sobrevive entre una apertura y otra es el almacenamiento.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";

// De a tramos: dentro de un mismo act() React no vuelve a dibujar, y en la app sí lo hace
// entre un reloj y el siguiente.
export async function avanzar(ms: number): Promise<void> {
  for (let falta = ms; falta > 0; falta -= 100) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(100, falta));
    });
  }
}

export async function abrirApp(ruta: string): Promise<void> {
  cleanup();
  vi.resetModules();
  window.history.replaceState(null, "", ruta);
  localStorage.setItem("mi-coach:auth-ok", String(Date.now()));
  const [{ App }, { crearRouter }, { bajarElResto }] = await Promise.all([
    import("../App"),
    import("../marco/rutasApp"),
    import("../marco/porPartes"),
  ]);
  // Con el reloj simulado no se puede esperar a que se lea un archivo: se leen todos antes.
  await bajarElResto();
  render(<App router={crearRouter()} />);
  await avanzar(50);
}

/** Vuelve al teléfono después de tenerlo bloqueado o en otra app. */
export function cambiarVisibilidad(estado: "visible" | "hidden"): void {
  Object.defineProperty(document, "visibilityState", { value: estado, configurable: true });
  fireEvent(document, new Event("visibilitychange"));
}

export const campo = (nombre: string) => screen.getByLabelText(nombre) as HTMLInputElement;

/* ---------- Pantalla de ejercicio ---------- */

export const PESO = "Peso, kg";
export const REPS = "Reps";
export const RPE = "RPE";

export const enfocar = (nombre: string) => act(() => campo(nombre).focus());
export const soltar = () => act(() => (document.activeElement as HTMLElement | null)?.blur());
export const teclear = (nombre: string, valor: string) =>
  fireEvent.change(campo(nombre), { target: { value: valor } });
export const tocar = (nombre: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name: nombre }));

/** Escribe en un campo, lo suelta y espera a que se guarde, sin llegar a que avance de serie. */
export async function escribir(nombre: string, valor: string): Promise<void> {
  enfocar(nombre);
  teclear(nombre, valor);
  soltar();
  await avanzar(500);
}

const botonSerie = (n: number) =>
  within(screen.getByRole("group", { name: "Elegir serie" })).getByRole("button", {
    name: new RegExp(`^Serie ${n}\\b`),
  });
export const elegirSerie = (n: number) => fireEvent.click(botonSerie(n));
export const serieElegida = (): number =>
  [1, 2, 3].find((n) => botonSerie(n).getAttribute("aria-pressed") === "true")!;

/** Lo que dice la tabla de una serie: objetivo, real y e1RM. */
export const enTabla = (n: number): string[] =>
  [...screen.getAllByRole("row")[n].querySelectorAll("td")].slice(1).map((c) => c.textContent!.trim());
