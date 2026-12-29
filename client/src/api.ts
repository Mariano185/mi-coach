// Cliente fetch tipado. Una función por endpoint. Rutas relativas (proxy de Vite → :3001).
import type {
  Exercise,
  IngestaDiaria,
  Mesociclo,
  MesocicloConSemanas,
  NutricionDia,
  ProgramDayDetail,
  ProgramExerciseDetail,
  ProgramSet,
  ProgramWeek,
  ProgramWeekDetail,
  RegistroCorporal,
  Stats,
  TracEntry,
  UpdateProgramSetTargetInput,
  UpsertIngestaDiariaInput,
  UpsertRegistroCorporalInput,
  UpsertTracInput,
} from "./types";
import { setAuthedFlag } from "./authState";
import { reportConnectivity } from "./connectivity";

// Flag para evitar loops infinitos cuando /api/auth/status devuelve 401.
let redirectingToLogin = false;

function redirectToLogin(): void {
  if (redirectingToLogin) return;
  if (location.pathname === "/login") return;
  redirectingToLogin = true;
  const next = encodeURIComponent(location.pathname + location.search);
  location.href = `/login?next=${next}`;
}

// Error de red: el fetch ni siquiera llegó al server (offline, DNS, server
// caído, túnel roto). NO implica falta de auth — a diferencia de un 401, acá
// el server nunca respondió, así que no sabemos nada sobre la sesión.
export class NetworkError extends Error {
  readonly isNetworkError = true;
  readonly sourceError?: unknown;
  constructor(sourceError?: unknown) {
    super("sin conexión con el servidor");
    this.name = "NetworkError";
    this.sourceError = sourceError;
  }
}

export function isNetworkError(e: unknown): e is NetworkError {
  return e instanceof NetworkError;
}

// El server contestó con un error. `propio` = vino con nuestro JSON de error; sin eso puede ser
// cualquiera en el medio (el portal de un WiFi público, un proxy) y no dice nada del pedido.
export class ErrorHttp extends Error {
  constructor(readonly status: number, readonly propio: boolean, mensaje: string) {
    super(mensaje);
    this.name = "ErrorHttp";
  }
}

// Cuándo contestó el server cada dato leído, según su propio reloj. Lo que sale del cache del
// service worker conserva la fecha original, así se sabe si es anterior a una serie ya guardada.
const leidos = new WeakMap<object, number>();
export const fechaDeLectura = (dato: object): number => leidos.get(dato) ?? 0;
export function anotarLectura(dato: unknown, ms: number): void {
  if (dato && typeof dato === "object") leidos.set(dato, Math.max(ms, fechaDeLectura(dato)));
}

export async function req<T>(url: string, options?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      credentials: "include", // enviar/recibir cookie de sesión
      ...options,
    });
  } catch (e) {
    // No redirigir a login acá: un fallo de red no dice nada sobre la sesión.
    reportConnectivity(false);
    throw new NetworkError(e);
  }

  if (res.status === 401) {
    // El server sí respondió: la sesión venció o no existe. Acá sí es un 401 real.
    setAuthedFlag(false);
    redirectToLogin();
    throw new Error("no autenticado");
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
    const error = typeof body?.error === "string" ? body.error : null;
    throw new ErrorHttp(res.status, error !== null, error ?? `Error ${res.status}`);
  }
  const dato = (await res.json()) as T;
  anotarLectura(dato, Date.parse(res.headers.get("Date") ?? "") || Date.now());
  return dato;
}

export const api = {
  getExercises: () => req<Exercise[]>("/api/exercises"),

  upsertCuerpo: (input: UpsertRegistroCorporalInput) =>
    req<RegistroCorporal>("/api/cuerpo", { method: "PUT", body: JSON.stringify(input) }),

  getStats: () => req<Stats>("/api/stats"),

  // Mesociclos
  getMesociclos: () => req<MesocicloConSemanas[]>("/api/mesociclos"),
  getMesociclo: (id: number) =>
    req<Mesociclo & { semanas: ProgramWeek[] }>(`/api/mesociclos/${id}`),

  // Programa estructurado
  getProgramWeeks: () => req<ProgramWeek[]>("/api/program/weeks"),
  getProgramWeeksByMesociclo: (id: number | null) =>
    req<ProgramWeek[]>(
      id == null ? "/api/program/weeks?mesociclo_id=null" : `/api/program/weeks?mesociclo_id=${id}`
    ),
  getProgramWeek: (id: number) => req<ProgramWeekDetail>(`/api/program/weeks/${id}`),
  getProgramDay: (id: number) => req<ProgramDayDetail>(`/api/program/days/${id}`),
  updateProgramDay: (
    id: number,
    input: {
      titulo?: string | null;
      warmup?: string | null;
      notas?: string | null;
      notas_atleta?: string | null;
      fecha?: string | null;
      hora_inicio?: string | null;
      hora_fin?: string | null;
    }
  ) =>
    req<ProgramDayDetail>(`/api/program/days/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  getProgramExercise: (id: number) =>
    req<ProgramExerciseDetail>(`/api/program/exercises/${id}`),
  updateProgramSetTarget: (id: number, input: UpdateProgramSetTargetInput) =>
    req<ProgramSet>(`/api/program/sets/${id}/target`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),

  getTrac: (fecha: string) => req<TracEntry | null>(`/api/trac?fecha=${fecha}`),
  upsertTrac: (input: UpsertTracInput) =>
    req<TracEntry>("/api/trac", { method: "PUT", body: JSON.stringify(input) }),
  getIngesta: (fecha: string) => req<IngestaDiaria | null>(`/api/ingesta?fecha=${fecha}`),
  upsertIngesta: (input: UpsertIngestaDiariaInput) =>
    req<IngestaDiaria>("/api/ingesta", { method: "PUT", body: JSON.stringify(input) }),
  getNutricionDia: (fecha: string) => req<NutricionDia>(`/api/nutricion/dia?fecha=${fecha}`),

  // Auth
  login: (password: string) =>
    req<{ ok: true }>("/api/auth/login", { method: "POST", body: JSON.stringify({ password }) }),
  logout: () => req<{ ok: true }>("/api/auth/logout", { method: "POST" }),
  authStatus: () =>
    req<{ authenticated: boolean; password_configured: boolean }>("/api/auth/status"),
};
