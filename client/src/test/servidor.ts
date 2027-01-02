// Server simulado en el borde HTTP: reemplaza a fetch y nada más. Tiene un día con dos
// ejercicios y guarda las series como el real, para que releer devuelva lo guardado.
import { vi } from "vitest";
import { sumarDias } from "../fecha";
import type {
  BasicE1rm,
  DiaQueToca,
  IngestaDiaria,
  ObjetivoNutricional,
  PasosDiarios,
  ProgramDayCard,
  ProgramDayDetail,
  ProgramExerciseDetail,
  ProgramSet,
  ProgresionEjercicioSerie,
  RegistroCorporal,
  ResumenDia,
  TracEntry,
  WeightTrendPoint,
} from "../types";

/** Qué contesta al guardar una serie. */
export type Respuesta =
  | "ok"
  | "sin-red"
  | "cuelga"
  | "portal" // el WiFi público: 200 con su propia página
  | { status: number; error?: string };

export interface Pedido {
  set_id: number;
  body: Partial<ProgramSet> & { cargada_en?: string };
}

const BANCA = 11;
const REMO = 12;
export const RUTAS = {
  banca: `/programa/dias/2/ejercicios/${BANCA}`,
  remo: `/programa/dias/2/ejercicios/${REMO}`,
  dia: "/programa/dias/2",
  resumen: "/programa/dias/2/resumen",
  semana: "/programa/semanas/1",
};

const serie = (id: number, ej: number, n: number, cambios: Partial<ProgramSet> = {}): ProgramSet => ({
  id,
  program_exercise_id: ej,
  n_serie: n,
  target_reps: 5,
  target_rpe: 8,
  target_peso: 100,
  real_peso: null,
  real_reps: null,
  real_rpe: null,
  hecha: 0,
  notas: null,
  e1rm: null,
  e1rm_confianza: null,
  tonelaje: null,
  rir: null,
  ...cambios,
});

export function crearServidor() {
  const s = {
    conexion: true,
    sesion: { authenticated: true, password_configured: true },
    /** La que acepta el ingreso. */
    clave: "correcta",
    /** Contestación por número de serie; las que no están contestan "ok". */
    respuestas: new Map<number, Respuesta>(),
    pedidos: [] as Pedido[],
    /** Congela las lecturas: contesta como el cache del service worker, con su fecha vieja. */
    cache: null as null | { fecha: Date; series: ProgramSet[] },
    series: [serie(1, BANCA, 1), serie(2, BANCA, 2), serie(3, BANCA, 3), serie(4, REMO, 1)],
    /** Para que el coach pida otra cosa: pisa estos datos en los dos ejercicios. */
    pide: {} as Partial<ProgramExerciseDetail>,
    /** Con un e1RM mayor a este, la serie es Récord. */
    mejorE1rm: null as number | null,
    records: [] as ResumenDia["records"],
    /** Lo que cambia del día respecto del de siempre, y cada cambio que llegó. */
    dia: {} as Partial<ProgramDayDetail>,
    cambiosDelDia: [] as Array<Partial<ProgramDayDetail>>,
    /** Más días de la semana, después del de siempre. */
    otrosDias: [] as Array<Partial<ProgramDayCard>>,
    /** Lo que el server cree que toca. */
    toca: { fecha: "2026-12-29", week_id: 1, day_id: 2 } as DiaQueToca,
    trac: new Map<string, Partial<TracEntry>>(),
    ingesta: new Map<string, IngestaDiaria>(),
    /** El mismo para todas las fechas. */
    objetivo: null as ObjetivoNutricional | null,
    pasos: new Map<string, PasosDiarios>(),
    cuerpo: [] as RegistroCorporal[],
    tendenciaPeso: [] as WeightTrendPoint[],
    /** Los básicos, como los resume /api/stats. */
    basicos: [] as BasicE1rm[],
    /** Sesiones anteriores, las mismas para los dos ejercicios. */
    sesiones: [] as Array<{ fecha: string; series: Array<Partial<ProgresionEjercicioSerie>> }>,
    congelarLecturas() {
      s.cache = { fecha: new Date(), series: structuredClone(s.series) };
    },
  };

  const ejercicio = (id: number, series: ProgramSet[]) => ({
    id,
    day_id: 2,
    week_id: 1,
    exercise_id: id === BANCA ? 1 : 2,
    nombre_libre: null,
    nombre: id === BANCA ? "Banca" : "Remo",
    seccion: id === BANCA ? "main" : "accesorio",
    reps_text: "3×5",
    carga_text: "100 kg",
    rpe_text: "8",
    notas: null,
    orden: id,
    rastrea_e1rm: 1 as const,
    implemento: "barra",
    barra_kg: 20,
    ...s.pide,
    dia: 1,
    tipo: null,
    sets: series.filter((x) => x.program_exercise_id === id),
  });
  const avance = (series: ProgramSet[]) => {
    const hechas = series.filter((x) => x.hecha);
    return {
      n_series: series.length,
      n_series_hechas: hechas.length,
      series_hechas_ids: hechas.map((x) => x.id),
    };
  };
  const dia = () => ({
    id: 2, week_id: 1, dia: 1, tipo: null, titulo: "Empuje", warmup: null, notas: null,
    notas_atleta: null, fecha: null, hora_inicio: null, hora_fin: null, orden: 0, ...s.dia,
  });

  const nutricion = (fecha: string) => ({
    fecha, ingesta: s.ingesta.get(fecha) ?? null, objetivo: s.objetivo,
  });

  function leer(ruta: string, series: ProgramSet[]): unknown {
    const semana = {
      id: 1, semana: 1, nombre: null, bloque: null, notas: null, fecha_creada: "2026-12-01",
      activa: 1, mesociclo_id: null,
    };
    if (ruta === "/api/program/weeks?avance=1") return [{ ...semana, ...avance(series) }];
    if (ruta === "/api/mesociclos") return [];
    if (ruta === "/api/program/hoy") return s.toca;
    if (ruta === "/api/stats") return { basicos: s.basicos, tendencia_peso: s.tendenciaPeso, volumen_semanal: [] };
    if (ruta.startsWith("/api/nutricion/dia")) {
      const fecha = ruta.slice(-10);
      return { ...nutricion(fecha), pasos: s.pasos.get(fecha) ?? null };
    }
    const rango = ruta.match(/^\/api\/nutricion\/rango\?desde=(.+)&hasta=(.+)$/);
    if (rango) {
      const filas = [];
      for (let f = rango[1]; f <= rango[2]; f = sumarDias(f, 1)) filas.push(nutricion(f));
      return filas;
    }
    if (ruta === "/api/cuerpo") return s.cuerpo;
    if (ruta === "/api/auth/status") return s.sesion;
    const progresion = ruta.match(/^\/api\/coach\/progresion\/(\d+)/);
    if (progresion) return { ejercicio: { id: Number(progresion[1]), nombre: "Banca" }, sesiones: s.sesiones };
    if (ruta === "/api/program/weeks/1") {
      return { ...semana, days: [
          { ...dia(), n_ejercicios: 2, nombre_ejercicios: "Banca", ...avance(series) },
          ...s.otrosDias.map((d) => ({ ...dia(), n_ejercicios: 1, nombre_ejercicios: null, ...d })),
        ],
      };
    }
    if (ruta === "/api/program/weeks/1/volumen") return [];
    // Una semana posterior, sin el día de siempre.
    if (ruta === "/api/program/weeks/9") {
      return { ...semana, id: 9, semana: 2, days: s.otrosDias.map((d) => ({ ...dia(), ...d, week_id: 9 })) };
    }
    if (ruta === "/api/program/days/2") {
      return {
        ...dia(), semana: 1, nombre_semana: null,
        exercises: [BANCA, REMO].map((id) => {
          const { sets, ...e } = ejercicio(id, series);
          return { ...e, ...avance(sets) };
        }),
      };
    }
    if (ruta === "/api/program/days/2/resumen") {
      const { n_series, n_series_hechas } = avance(series);
      return { day_id: 2, n_series, n_series_hechas, duracion_min: 62, tonelaje: 5230, records: s.records };
    }
    const id = Number(ruta.match(/^\/api\/program\/exercises\/(\d+)$/)?.[1]);
    return id === BANCA || id === REMO ? ejercicio(id, series) : null;
  }

  const json = (dato: unknown, status = 200, fecha = new Date()) =>
    new Response(JSON.stringify(dato), {
      status,
      headers: { "Content-Type": "application/json", Date: fecha.toUTCString() },
    });

  function guardar(set_id: number, body: Pedido["body"]): Response {
    const fila = s.series.find((x) => x.id === set_id)!;
    const { cargada_en: _, ...valores } = body;
    Object.assign(fila, valores);
    fila.hecha = fila.real_peso != null && fila.real_reps != null ? 1 : 0;
    // No es la cuenta real (la hace el server): alcanza con un número reconocible.
    const con = fila.hecha && fila.real_rpe != null;
    fila.e1rm = con ? fila.real_peso! + 23.5 : null;
    fila.e1rm_confianza = con ? "alta" : null;
    const es_record = s.mejorE1rm != null && fila.e1rm != null && fila.e1rm > s.mejorE1rm;
    return json({ ...fila, es_record, mejor_e1rm_anterior: s.mejorE1rm });
  }

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, opciones: RequestInit = {}): Promise<Response> => {
      const ruta = String(url);
      const set_id = Number(ruta.match(/^\/api\/program\/sets\/(\d+)$/)?.[1]);

      if (opciones.method === "PATCH" && set_id) {
        const respuesta = s.conexion ? s.respuestas.get(set_id) ?? "ok" : "sin-red";
        const body = JSON.parse(String(opciones.body)) as Pedido["body"];
        s.pedidos.push({ set_id, body });
        if (respuesta === "sin-red") throw new TypeError("Failed to fetch");
        if (respuesta === "portal") return new Response("<html>Aceptá los términos</html>");
        if (respuesta === "cuelga") {
          return new Promise((_, rechazar) =>
            opciones.signal?.addEventListener("abort", () => rechazar(new DOMException("", "AbortError")))
          );
        }
        if (respuesta === "ok") return guardar(set_id, body);
        return respuesta.error
          ? json({ error: respuesta.error }, respuesta.status)
          : new Response("<html></html>", { status: respuesta.status });
      }

      if (opciones.method === "PATCH" && ruta === "/api/program/days/2") {
        if (!s.conexion) throw new TypeError("Failed to fetch");
        const cambios = JSON.parse(String(opciones.body)) as Partial<ProgramDayDetail>;
        s.cambiosDelDia.push(cambios);
        Object.assign(s.dia, cambios);
        return json(dia());
      }
      if (opciones.method === "PUT" && ruta === "/api/trac") {
        if (!s.conexion) throw new TypeError("Failed to fetch");
        const trac = JSON.parse(String(opciones.body)) as TracEntry;
        s.trac.set(trac.fecha, trac);
        return json(trac);
      }
      if (opciones.method === "PUT" && ruta === "/api/ingesta") {
        if (!s.conexion) throw new TypeError("Failed to fetch");
        const ingesta = JSON.parse(String(opciones.body)) as IngestaDiaria;
        s.ingesta.set(ingesta.fecha, ingesta);
        return json(ingesta);
      }
      if (opciones.method === "PUT" && ruta === "/api/cuerpo") {
        if (!s.conexion) throw new TypeError("Failed to fetch");
        const registro = JSON.parse(String(opciones.body)) as RegistroCorporal;
        s.cuerpo = [...s.cuerpo.filter((r) => r.fecha !== registro.fecha), registro].sort((a, b) =>
          a.fecha.localeCompare(b.fecha)
        );
        return json(registro);
      }
      if (opciones.method === "POST" && ruta === "/api/auth/login") {
        if (!s.conexion) throw new TypeError("Failed to fetch");
        const { password } = JSON.parse(String(opciones.body)) as { password: string };
        if (password !== s.clave) return json({ error: "password incorrecto" }, 401);
        s.sesion.authenticated = true;
        return json({ ok: true });
      }
      if (ruta === "/api/health") {
        if (!s.conexion) throw new TypeError("Failed to fetch");
        return json({ ok: true });
      }
      // Sin conexión, las lecturas salen del cache del service worker si lo hay.
      if (!s.conexion && !s.cache) throw new TypeError("Failed to fetch");
      if (ruta.startsWith("/api/trac?fecha=")) return json(s.trac.get(ruta.slice(16)) ?? null);
      const dato = leer(ruta, s.cache?.series ?? s.series);
      return dato === null ? json({ error: "no encontrado" }, 404) : json(dato, 200, s.cache?.fecha);
    })
  );
  return s;
}

export type Servidor = ReturnType<typeof crearServidor>;
