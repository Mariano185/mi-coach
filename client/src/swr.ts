// Configuración central de SWR. El fetcher reutiliza `req()` de la capa de API,
// así se preserva el manejo de auth (cookie + redirect a login en 401).
//
// Convención de keys: la URL del endpoint GET (string). Es la misma que usa
// `req()`, así que el fetcher es un passthrough tipado. Para revalidar tras una
// mutación, llamá `mutate(key)` con la misma URL.
import { SWRConfig, type SWRConfiguration } from "swr";
import { anotarLectura, fechaDeLectura, isNetworkError, req } from "./api";

// Fetcher genérico: la key ES la URL. SWR cachea por key.
export function swrFetcher<T>(url: string): Promise<T> {
  return req<T>(url);
}

// Keys de los endpoints del programa (un solo lugar para no tipear strings sueltos).
export const swrKeys = {
  programHoy: () => "/api/program/hoy",
  programWeeks: () => "/api/program/weeks?avance=1",
  programWeek: (id: number) => `/api/program/weeks/${id}`,
  programVolumen: (id: number) => `/api/program/weeks/${id}/volumen`,
  mesociclos: () => "/api/mesociclos",
  mesociclo: (id: number) => `/api/mesociclos/${id}`,
  programDay: (id: number) => `/api/program/days/${id}`,
  programResumen: (id: number) => `/api/program/days/${id}/resumen`,
  programExercise: (id: number) => `/api/program/exercises/${id}`,
  // Un año: "la última vez" de un ejercicio que se dejó de hacer puede estar lejos.
  // Diez años: el mejor histórico puede ser viejo.
  progresion: (exercise_id: number) => `/api/coach/progresion/${exercise_id}?dias=3650`,
  stats: () => "/api/stats",
  exercises: () => "/api/exercises",
  trac: (fecha: string) => `/api/trac?fecha=${fecha}`,
  ingesta: (fecha: string) => `/api/ingesta?fecha=${fecha}`,
  cuerpo: () => "/api/cuerpo",
  nutricionDia: (fecha: string) => `/api/nutricion/dia?fecha=${fecha}`,
  nutricionRango: (desde: string, hasta: string) =>
    `/api/nutricion/rango?desde=${desde}&hasta=${hasta}`,
} as const;

// Si lo que llega es igual a lo que ya estaba, SWR conserva el objeto viejo: hay que pasarle la
// fecha de la lectura nueva, o parecería un dato anterior a series ya guardadas.
const iguales = SWRConfig.defaultValue.compare;
function comparar(a: unknown, b: unknown): boolean {
  const son = iguales(a, b);
  if (son && b && typeof b === "object") anotarLectura(a, fechaDeLectura(b));
  return son;
}

// Config global. `keepPreviousData` evita el parpadeo al navegar: muestra el
// dato anterior mientras revalida la nueva key.
export const swrConfig: SWRConfiguration = {
  fetcher: swrFetcher,
  compare: comparar,
  keepPreviousData: true,
  revalidateOnFocus: true,
  revalidateOnReconnect: true,
  // Dedup de requests idénticas en una ventana corta (navegación rápida).
  dedupingInterval: 2000,
  // Offline, cada request rebota con backoff y llena la consola de ruido sin
  // ganar nada: el service worker ya sirvió el cache o no hay nada que servir.
  shouldRetryOnError: (err) => !isNetworkError(err),
};
