// Registro de series: el único lugar que guarda, encola y envía lo que carga el atleta
// (ADR 0004). Las pantallas llaman a guardarSerie() y leen con los hooks de lecturas.ts.
//
// - Cada cambio entra primero en la cola, que vive en el teléfono (localStorage), y sale
//   recién cuando el server lo confirma. Cerrar la app no pierde nada.
// - Se envía de a uno y en orden de carga. Los cambios no se juntan aunque sean de la misma
//   serie: cada uno lleva su propio instante y de ahí salen la hora de inicio y la de fin.
// - Si no hay red, venció la sesión o falló el server, el cambio espera en la cola. Si el server
//   lo rechaza (la serie ya no existe, el valor no vale), sale, se avisa y siguen los demás.
// - Lo confirmado también se recuerda: sin señal, el cache puede devolver una lectura anterior a
//   una serie que ya se guardó, y hay que seguir mostrándola.
import { useSyncExternalStore } from "react";
import { mutate } from "swr";
import { ErrorHttp, fechaDeLectura, req } from "../api";
import type { ProgramSet, RecordDeSerie } from "../types";

export type Valores = Pick<ProgramSet, "real_peso" | "real_reps" | "real_rpe">;
export type Cambios = Partial<Valores>;

/** De qué serie se trata: alcanza para ubicarla en cada pantalla y para nombrarla en un aviso. */
export interface Ubicacion {
  set_id: number;
  exercise_id: number; // program_exercises.id
  day_id: number;
  week_id: number;
  ejercicio: string;
  n_serie: number;
}

export interface Registrada extends Ubicacion {
  id: string;
  cargada_en: string; // ISO
  cambios: Cambios;
  con_valor: boolean; // cómo quedó la serie: con algún valor real…
  hecha: boolean; // …y si completa
  recien_hecha: boolean; // recién pasó a hecha con este cambio
}
export interface Pendiente extends Registrada {
  intentos: number; // veces que se intentó enviar la cola con este adentro y falló
  sesion: string;
}
export interface Confirmada extends Registrada {
  fila: ProgramSet; // la serie como la devolvió el server
  confirmada_en: number; // ms, reloj del server
}
export interface Rechazada extends Ubicacion {
  id: string;
  cambios: Cambios;
  motivo: string;
}

export interface EstadoRegistro {
  pendientes: Pendiente[];
  confirmadas: Confirmada[];
  rechazadas: Rechazada[];
}

const CLAVE = "mi-coach:registro";
const MAX_CONFIRMADAS = 400;
const ESPERA_MAXIMA_MS = 10_000; // un WiFi que asocia pero no rutea no contesta nunca
const REINTENTO_MS = 30_000;
const RECHAZOS = new Set([400, 404, 409, 422]);
const VACIO: EstadoRegistro = { pendientes: [], confirmadas: [], rechazadas: [] };

// Identifica esta apertura de la app: el Récord se avisa solo por series cargadas en ella.
const SESION = Math.random().toString(36).slice(2);
let contador = 0;

/* ---------- Estado, en memoria y en el teléfono ---------- */

function leerTelefono(): EstadoRegistro | null {
  try {
    const crudo = localStorage.getItem(CLAVE);
    return crudo ? { ...VACIO, ...(JSON.parse(crudo) as Partial<EstadoRegistro>) } : VACIO;
  } catch {
    return null; // sin almacenamiento: queda lo que haya en memoria
  }
}

function escribirTelefono(e: EstadoRegistro): boolean {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(e));
    return true;
  } catch {
    return false;
  }
}

let estado = leerTelefono() ?? VACIO;
let persiste = true;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

function actualizar(cambiar: (e: EstadoRegistro) => EstadoRegistro): void {
  // Parte de lo que hay en el teléfono, por si otra pestaña lo cambió.
  estado = cambiar((persiste && leerTelefono()) || estado);
  persiste = escribirTelefono(estado);
  if (!persiste && estado.confirmadas.length > 0) {
    // Sin lugar: lo confirmado ya está en el server, lo pendiente no.
    estado = { ...estado, confirmadas: [] };
    persiste = escribirTelefono(estado);
  }
  avisar();
}

window.addEventListener("storage", (e) => {
  if (e.key !== CLAVE && e.key !== null) return;
  estado = leerTelefono() ?? estado;
  avisar();
});

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
};
export const useRegistro = (): EstadoRegistro => useSyncExternalStore(suscribir, () => estado);
/** false = el teléfono no deja guardar (modo privado, sin espacio): lo pendiente vive en memoria. */
export const usePersiste = (): boolean => useSyncExternalStore(suscribir, () => persiste);

/* ---------- Guardar ---------- */

/** Encola un cambio de una serie y trata de enviarlo. `antes` es la serie como se ve ahora. */
export function guardarSerie(donde: Ubicacion, antes: Valores, cambios: Cambios): void {
  const reales = Object.fromEntries(
    Object.entries(cambios).filter(([k, v]) => v !== undefined && v !== antes[k as keyof Valores])
  ) as Cambios;
  if (Object.keys(reales).length === 0) return;

  const hecha = (v: Valores) => v.real_peso != null && v.real_reps != null;
  const despues = { ...antes, ...reales };
  const pendiente: Pendiente = {
    ...donde,
    id: `${SESION}-${++contador}`,
    cargada_en: new Date().toISOString(),
    cambios: reales,
    con_valor: Object.values(despues).some((v) => v != null),
    hecha: hecha(despues),
    recien_hecha: hecha(despues) && !hecha(antes),
    intentos: 0,
    sesion: SESION,
  };
  actualizar((e) => ({ ...e, pendientes: [...e.pendientes, pendiente] }));
  void enviarPendientes();
}

export function descartarRechazo(id: string): void {
  actualizar((e) => ({ ...e, rechazadas: e.rechazadas.filter((r) => r.id !== id) }));
}

/* ---------- Enviar ---------- */

export interface Confirmacion {
  pendiente: Pendiente;
  fila: FilaGuardada;
  /** Se envió apenas se cargó, no en diferido. */
  directa: boolean;
}
const alConfirmarse = new Set<(c: Confirmacion) => void>();
export function alConfirmar(f: (c: Confirmacion) => void): () => void {
  alConfirmarse.add(f);
  return () => {
    alConfirmarse.delete(f);
  };
}

/** La serie como la devuelve el server al guardarla. */
export type FilaGuardada = ProgramSet & RecordDeSerie;

type Resultado = { fila: FilaGuardada } | { rechazo: string } | "espera";

async function mandar(p: Pendiente): Promise<Resultado> {
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), ESPERA_MAXIMA_MS);
  try {
    const fila = await req<FilaGuardada>(`/api/program/sets/${p.set_id}`, {
      method: "PATCH",
      body: JSON.stringify({ ...p.cambios, cargada_en: p.cargada_en }),
      signal: corte.signal,
    });
    // Un portal de WiFi puede contestar 200 con otra cosa: solo vale nuestra serie.
    return fila?.id === p.set_id ? { fila } : "espera";
  } catch (e) {
    return e instanceof ErrorHttp && e.propio && RECHAZOS.has(e.status)
      ? { rechazo: e.message }
      : "espera";
  } finally {
    clearTimeout(reloj);
  }
}

const sin = (lista: Pendiente[], id: string) => lista.filter((p) => p.id !== id);

/** true = quedó algo esperando: no tiene sentido insistir enseguida. */
async function vaciarCola(): Promise<boolean> {
  let enviadas = false;
  let espera = false;
  for (;;) {
    estado = (persiste && leerTelefono()) || estado;
    const p = estado.pendientes[0];
    if (!p) break;
    const r = await mandar(p);

    if (r === "espera") {
      // Las que esperan atrás tampoco salieron: van a llegar en diferido.
      actualizar((e) => ({
        ...e,
        pendientes: e.pendientes.map((x) => ({ ...x, intentos: x.intentos + 1 })),
      }));
      reintentar();
      espera = true;
      break;
    }
    if ("rechazo" in r) {
      const { id, set_id, exercise_id, day_id, week_id, ejercicio, n_serie, cambios } = p;
      actualizar((e) => ({
        ...e,
        pendientes: sin(e.pendientes, id),
        rechazadas: [
          ...e.rechazadas,
          { id, set_id, exercise_id, day_id, week_id, ejercicio, n_serie, cambios, motivo: r.rechazo },
        ],
      }));
    } else {
      const { intentos, sesion, ...registrada } = p;
      const confirmada = { ...registrada, fila: r.fila, confirmada_en: fechaDeLectura(r.fila) };
      actualizar((e) => ({
        ...e,
        pendientes: sin(e.pendientes, p.id),
        confirmadas: [...e.confirmadas, confirmada].slice(-MAX_CONFIRMADAS),
      }));
      const directa = intentos === 0 && sesion === SESION;
      alConfirmarse.forEach((f) => f({ pendiente: p, fila: r.fila, directa }));
    }
    enviadas = true;
  }
  // Las pantallas abiertas releen lo que depende de las series: avances, e1RM, volumen.
  if (enviadas) void mutate((clave) => typeof clave === "string");
  return espera;
}

let reintento: ReturnType<typeof setTimeout> | undefined;
function reintentar(): void {
  clearTimeout(reintento);
  reintento = setTimeout(() => void enviarPendientes(), REINTENTO_MS);
}

// Con la app abierta en dos pestañas, envía una sola a la vez.
const conCandado = async (tarea: () => Promise<boolean>): Promise<boolean> =>
  navigator.locks ? await navigator.locks.request("mi-coach:envio", tarea) : tarea();

let enviando: Promise<void> | null = null;

/** Envía lo pendiente. Se puede llamar en cualquier momento: si ya está enviando, no repite. */
export function enviarPendientes(): Promise<void> {
  if (estado.pendientes.length === 0) return Promise.resolve();
  enviando ??= conCandado(vaciarCola)
    .then((espera) => {
      enviando = null;
      // Algo que entró justo cuando terminaba de vaciarse.
      if (!espera) return enviarPendientes();
    })
    .catch(() => {
      enviando = null;
      reintentar();
    });
  return enviando;
}
