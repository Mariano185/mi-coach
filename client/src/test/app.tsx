// Abre la app como la abre el teléfono: módulos recién cargados, sin nada en memoria. Lo único
// que sobrevive entre una apertura y otra es el almacenamiento.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";

export async function avanzar(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

export async function abrirApp(ruta: string): Promise<void> {
  cleanup();
  vi.resetModules();
  window.history.replaceState(null, "", ruta);
  localStorage.setItem("mi-coach:auth-ok", String(Date.now()));
  const [{ App }, { crearRouter }] = await Promise.all([
    import("../App"),
    import("../marco/rutasApp"),
  ]);
  render(<App router={crearRouter()} />);
  await avanzar(50);
}

/** Vuelve al teléfono después de tenerlo bloqueado o en otra app. */
export function cambiarVisibilidad(estado: "visible" | "hidden"): void {
  Object.defineProperty(document, "visibilityState", { value: estado, configurable: true });
  fireEvent(document, new Event("visibilitychange"));
}

export const campo = (nombre: string) => screen.getByLabelText(nombre) as HTMLInputElement;
