// Combina lo que vino del server (o del cache) con lo que se cargó en el teléfono y esa lectura
// todavía no refleja: lo pendiente y lo confirmado después de leer.
import { fechaDeLectura } from "../api";
import { fechaLocal, horaLocal } from "../fecha";
import type {
  ProgramDayDetail,
  ProgramExerciseDetail,
  ProgramSet,
  ProgramWeekConAvance,
  ProgramWeekDetail,
} from "../types";
import type { EstadoRegistro, Pendiente, Registrada } from "./registro";

/** `en_telefono`: el server todavía no la confirmó, así que no tiene e1RM. */
export type SerieVista = ProgramSet & { en_telefono: boolean };
export type EjercicioVisto = Omit<ProgramExerciseDetail, "sets"> & { sets: SerieVista[] };

const confirmadasDespuesDe = (lectura: object, { confirmadas }: EstadoRegistro) => {
  const leido = fechaDeLectura(lectura);
  // El reloj del server viene en segundos: en el empate gana lo confirmado.
  return confirmadas.filter((c) => c.confirmada_en >= leido);
};

function conPendiente(s: SerieVista, p: Pendiente): SerieVista {
  return {
    ...s,
    ...p.cambios,
    hecha: p.hecha ? 1 : 0,
    e1rm: null,
    e1rm_confianza: null,
    tonelaje: null,
    rir: null,
    en_telefono: true,
  };
}

export function superponerEjercicio(
  detalle: ProgramExerciseDetail,
  registro: EstadoRegistro
): EjercicioVisto {
  const confirmadas = confirmadasDespuesDe(detalle, registro);
  return {
    ...detalle,
    sets: detalle.sets.map((s) => {
      let vista: SerieVista = { ...s, en_telefono: false };
      for (const c of confirmadas) if (c.set_id === s.id) vista = { ...vista, ...c.fila };
      for (const p of registro.pendientes) if (p.set_id === s.id) vista = conPendiente(vista, p);
      return vista;
    }),
  };
}

interface ConAvance {
  n_series_hechas: number;
  series_hechas_ids: number[];
}

function conAvance<T extends ConAvance>(fila: T, cambios: Registrada[]): T {
  if (cambios.length === 0) return fila;
  const hechas = new Set(fila.series_hechas_ids);
  for (const c of cambios) {
    if (c.hecha) hechas.add(c.set_id);
    else hechas.delete(c.set_id);
  }
  return { ...fila, series_hechas_ids: [...hechas], n_series_hechas: hechas.size };
}

interface ConHorario {
  fecha: string | null;
  hora_inicio?: string | null;
  hora_fin?: string | null;
}

// La fecha y las horas que va a poner el server, con sus mismas reglas (PATCH /program/sets/:id).
function conHorario<T extends ConHorario>(dia: T, cambios: Registrada[]): T {
  let { fecha, hora_inicio = null, hora_fin = null } = dia;
  for (const c of cambios) {
    if (!c.con_valor) continue;
    const momento = new Date(c.cargada_en);
    fecha ??= fechaLocal(momento);
    hora_inicio ??= horaLocal(momento);
    if (c.recien_hecha && fecha === fechaLocal(momento)) hora_fin = horaLocal(momento);
  }
  return { ...dia, fecha, hora_inicio, hora_fin };
}

export function superponerDia(dia: ProgramDayDetail, registro: EstadoRegistro): ProgramDayDetail {
  const cambios = [...confirmadasDespuesDe(dia, registro), ...registro.pendientes].filter(
    (c) => c.day_id === dia.id
  );
  if (cambios.length === 0) return dia;
  return {
    ...conHorario(dia, cambios),
    exercises: dia.exercises.map((e) =>
      conAvance(e, cambios.filter((c) => c.exercise_id === e.id))
    ),
  };
}

export function superponerSemanas(
  semanas: ProgramWeekConAvance[],
  registro: EstadoRegistro
): ProgramWeekConAvance[] {
  const cambios = [...confirmadasDespuesDe(semanas, registro), ...registro.pendientes];
  if (cambios.length === 0) return semanas;
  return semanas.map((s) => conAvance(s, cambios.filter((c) => c.week_id === s.id)));
}

export function superponerSemana(
  semana: ProgramWeekDetail,
  registro: EstadoRegistro
): ProgramWeekDetail {
  const cambios = [...confirmadasDespuesDe(semana, registro), ...registro.pendientes].filter(
    (c) => c.week_id === semana.id
  );
  if (cambios.length === 0) return semana;
  return {
    ...semana,
    days: semana.days.map((d) => {
      const delDia = cambios.filter((c) => c.day_id === d.id);
      return conHorario(conAvance(d, delDia), delDia);
    }),
  };
}
