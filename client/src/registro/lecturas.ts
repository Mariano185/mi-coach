// Lecturas del programa con lo cargado en el teléfono ya superpuesto. Las pantallas usan estas
// y no useSWR directo, para que una serie sin enviar se vea igual en todas.
import { useMemo } from "react";
import useSWR, { mutate, type SWRResponse } from "swr";
import { api } from "../api";
import { swrKeys } from "../swr";
import type {
  DiaQueToca,
  ProgramDayDetail,
  ProgramExerciseDetail,
  ProgramWeekConAvance,
  ProgramWeekDetail,
} from "../types";
import { useRegistro, type EstadoRegistro } from "./registro";
import { fechaDeLectura } from "../api";
import { hoyLocal } from "../fecha";
import {
  superponerDia,
  superponerEjercicio,
  superponerSemana,
  superponerSemanas,
} from "./superponer";

function useSuperpuesto<T extends { id: number }, V>(
  id: number | null,
  clave: (id: number) => string,
  superponer: (dato: T, registro: EstadoRegistro) => V
): Omit<SWRResponse<T>, "data"> & { data: V | undefined } {
  const valido = id != null && Number.isInteger(id);
  const { data, ...resto } = useSWR<T>(valido ? clave(id) : null);
  const registro = useRegistro();
  const vista = useMemo(
    // SWR muestra lo anterior mientras llega lo nuevo: acá sería mezclar dos cosas distintas.
    () => (data && data.id === id ? superponer(data, registro) : undefined),
    [data, id, registro, superponer]
  );
  return { ...resto, data: vista };
}

export const useEjercicio = (id: number | null) =>
  useSuperpuesto<ProgramExerciseDetail, ReturnType<typeof superponerEjercicio>>(
    id,
    swrKeys.programExercise,
    superponerEjercicio
  );
export const useDia = (id: number | null) =>
  useSuperpuesto<ProgramDayDetail, ProgramDayDetail>(id, swrKeys.programDay, superponerDia);
export const useSemana = (id: number | null) =>
  useSuperpuesto<ProgramWeekDetail, ProgramWeekDetail>(id, swrKeys.programWeek, superponerSemana);

/** Todas las semanas, de todos los mesociclos, con su avance. */
export function useSemanas(): Omit<SWRResponse<ProgramWeekConAvance[]>, "data"> & {
  data: ProgramWeekConAvance[] | undefined;
} {
  const { data, ...resto } = useSWR<ProgramWeekConAvance[]>(swrKeys.programWeeks());
  const registro = useRegistro();
  const vista = useMemo(() => data && superponerSemanas(data, registro), [data, registro]);
  return { ...resto, data: vista };
}

export interface Toca {
  /** Última semana creada; `null` si todavía no hay programa. */
  semana_id: number | null;
  /** Hasta que llegue puede faltar. */
  semana: ProgramWeekDetail | undefined;
  day_id: number | null;
}

/** Día que toca (GLOSSARY.md). Lo resuelve el server; la app solo lo corrige con lo que el server
 *  todavía no sabe: series sin enviar, o una lectura guardada de otro día. */
export function useDiaQueToca(): Omit<SWRResponse<DiaQueToca>, "data"> & { data: Toca | undefined } {
  const { data: server, ...resto } = useSWR<DiaQueToca>(swrKeys.programHoy());
  const { data: semana } = useSemana(server?.week_id ?? null);
  const { pendientes, confirmadas } = useRegistro();
  const hoy = hoyLocal();
  const data = useMemo(() => {
    if (!server) return undefined;
    const leido = fechaDeLectura(server);
    const alDia =
      server.fecha === hoy &&
      pendientes.length === 0 &&
      !confirmadas.some((c) => c.confirmada_en >= leido);
    // Si hoy se empezó un día de otra semana, en la última no está: solo el server sabe cuál es.
    const deOtraSemana =
      server.fecha === hoy && server.day_id != null && !semana?.days.some((d) => d.id === server.day_id);
    const day_id = alDia || !semana || deOtraSemana ? server.day_id : tocaEnLaSemana(semana, hoy);
    return { semana_id: server.week_id, semana, day_id };
  }, [server, semana, pendientes, confirmadas, hoy]);
  return { ...resto, data };
}

// La misma regla que diaQueToca() del server, sobre la semana con lo del teléfono superpuesto.
function tocaEnLaSemana({ days }: ProgramWeekDetail, hoy: string): number | null {
  const deHoy = days.filter((d) => d.fecha === hoy);
  const toca =
    deHoy.find((d) => d.n_series_hechas < d.n_series) ??
    deHoy[deHoy.length - 1] ??
    days.find((d) => d.n_series > 0 && d.n_series_hechas === 0);
  return toca?.id ?? null;
}

/** La semana en curso es la última que creó el coach, no la de número más alto. */
export const ultimaCreada = <T extends { id: number }>(semanas: T[]): T | undefined =>
  semanas.reduce<T | undefined>((u, s) => (u && u.id > s.id ? u : s), undefined);

/** Fecha, horas o notas de un día. No pasa por la cola: sin conexión falla y hay que avisar. */
export async function guardarDia(
  id: number,
  cambios: Parameters<typeof api.updateProgramDay>[1]
): Promise<void> {
  await api.updateProgramDay(id, cambios);
  await mutate(swrKeys.programDay(id));
  // La fecha y las horas también se ven en la semana y en el resumen.
  void mutate((clave) => typeof clave === "string" && clave.startsWith("/api/program/"));
}
