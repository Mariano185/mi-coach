// Tema de la app: automático (sigue al sistema), claro u oscuro. Se recuerda en el teléfono.
// index.html aplica lo mismo antes de pintar, para que no se vea un destello del otro tema.
import { useSyncExternalStore } from "react";

export type Tema = "auto" | "claro" | "oscuro";

const CLAVE = "mi-coach:tema";
const sistemaOscuro = window.matchMedia("(prefers-color-scheme: dark)");
const oyentes = new Set<() => void>();

function leer(): Tema {
  try {
    const t = localStorage.getItem(CLAVE);
    return t === "claro" || t === "oscuro" ? t : "auto";
  } catch {
    return "auto"; // Safari en modo privado
  }
}

let tema = leer();

function aplicar(): void {
  const oscuro = tema === "oscuro" || (tema === "auto" && sistemaOscuro.matches);
  document.documentElement.dataset.tema = oscuro ? "oscuro" : "claro";
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", oscuro ? "#17191f" : "#e6e8ec");
}

export function iniciarTema(): void {
  aplicar();
  sistemaOscuro.addEventListener("change", aplicar);
}

export function elegirTema(nuevo: Tema): void {
  tema = nuevo;
  try {
    localStorage.setItem(CLAVE, nuevo);
  } catch {
    // sin almacenamiento vale hasta cerrar la app
  }
  aplicar();
  oyentes.forEach((avisar) => avisar());
}

export function useTema(): Tema {
  return useSyncExternalStore(
    (avisar) => {
      oyentes.add(avisar);
      return () => oyentes.delete(avisar);
    },
    () => tema
  );
}
