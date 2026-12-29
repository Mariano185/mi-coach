// Lo que se cuenta de una sesión: Récords y resumen del día. Los e1RM y el tonelaje salen
// siempre de v_program_sets_e1rm (ADR 0002).
import type Database from "better-sqlite3";
import type { DiaQueToca, RecordDeSerie, ResumenDia } from "./types.js";

/** Minutos entre hora_inicio y hora_fin de program_days (alias pd); NULL si falta alguna. */
export const DURACION_MIN_SQL = `
  CASE WHEN pd.hora_inicio IS NOT NULL AND pd.hora_fin IS NOT NULL
       THEN (
         (CAST(substr(pd.hora_fin,1,2) AS INTEGER)*60 + CAST(substr(pd.hora_fin,4,2) AS INTEGER))
         - (CAST(substr(pd.hora_inicio,1,2) AS INTEGER)*60 + CAST(substr(pd.hora_inicio,4,2) AS INTEGER))
         + 1440
       ) % 1440
  END`;

// Series que compiten por el Récord: movimientos de competencia (rastrea_e1rm), confianza alta.
// `anterior` es el mejor de todas las demás; hay Récord si lo supera. Igualarlo no alcanza, y
// sin otra serie no hay con qué comparar (NULL).
const CANDIDATAS_SQL = `
  WITH candidatas AS (
    SELECT v.id, v.e1rm, pe.exercise_id, pe.day_id, e.nombre
      FROM v_program_sets_e1rm v
      JOIN program_exercises pe ON pe.id = v.program_exercise_id
      JOIN exercises e ON e.id = pe.exercise_id
     WHERE e.rastrea_e1rm = 1 AND v.e1rm_confianza = 'alta'
  )
  SELECT c.*, (SELECT MAX(o.e1rm) FROM candidatas o
                WHERE o.exercise_id = c.exercise_id AND o.id <> c.id) AS anterior
    FROM candidatas c`;

/** ¿La serie es Récord? Con el mejor e1RM del ejercicio sin contarla. */
export function recordDeSerie(db: Database.Database, setId: number): RecordDeSerie {
  const c = db.prepare(`${CANDIDATAS_SQL} WHERE c.id = ?`).get(setId) as
    | { e1rm: number; anterior: number | null }
    | undefined;
  return {
    es_record: c != null && c.anterior != null && c.e1rm > c.anterior,
    mejor_e1rm_anterior: c?.anterior ?? null,
  };
}

/** `undefined` si el día no existe. */
export function resumenDelDia(db: Database.Database, dayId: number): ResumenDia | undefined {
  const dia = db
    .prepare(
      `SELECT pd.id AS day_id, COUNT(v.id) AS n_series, COALESCE(SUM(v.hecha), 0) AS n_series_hechas,
              ROUND(COALESCE(SUM(CASE WHEN v.hecha = 1 THEN v.tonelaje END), 0), 1) AS tonelaje,
              ${DURACION_MIN_SQL} AS duracion_min
         FROM program_days pd
         LEFT JOIN program_exercises pe ON pe.day_id = pd.id
         LEFT JOIN v_program_sets_e1rm v ON v.program_exercise_id = pe.id
        WHERE pd.id = ?
        GROUP BY pd.id`
    )
    .get(dayId) as Omit<ResumenDia, "records"> | undefined;
  if (!dia) return undefined;

  const records = db
    .prepare(
      `SELECT exercise_id, nombre, e1rm, anterior
         FROM (${CANDIDATAS_SQL}) WHERE day_id = ? AND e1rm > anterior ORDER BY nombre`
    )
    .all(dayId) as ResumenDia["records"];
  return { ...dia, records };
}

/** Día que toca (GLOSSARY.md): el empezado en `hoy` o, si no hay, el primero sin series hechas
 *  de la última semana que se creó. */
export function diaQueToca(db: Database.Database, hoy: string): DiaQueToca {
  const week_id = db.prepare("SELECT MAX(id) FROM program_weeks").pluck().get() as number | null;
  const dias = db
    .prepare(
      `SELECT pd.id, pd.week_id, pd.fecha, COUNT(ps.id) AS total, COALESCE(SUM(ps.hecha), 0) AS hechas
         FROM program_days pd
         LEFT JOIN program_exercises pe ON pe.day_id = pd.id
         LEFT JOIN program_sets ps ON ps.program_exercise_id = pe.id
        WHERE pd.fecha = @hoy OR pd.week_id = @week_id
        GROUP BY pd.id
        ORDER BY pd.orden, pd.dia, pd.id`
    )
    .all({ hoy, week_id }) as Array<{
    id: number;
    week_id: number;
    fecha: string | null;
    total: number;
    hechas: number;
  }>;
  const deHoy = dias.filter((d) => d.fecha === hoy);
  const toca =
    deHoy.find((d) => d.hechas < d.total) ??
    deHoy.at(-1) ??
    dias.find((d) => d.total > 0 && d.hechas === 0);
  return { fecha: hoy, week_id, day_id: toca?.id ?? null };
}
