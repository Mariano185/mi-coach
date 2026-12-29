// Lecturas del programa con lo cargado en el teléfono ya superpuesto. Las pantallas usan estas
// y no useSWR directo, para que una serie sin enviar se vea igual en todas.
import { useMemo } from "react";
import useSWR, { mutate, type SWRResponse } from "swr";
import { api } from "../api";
import { swrKeys } from "../swr";
import type {
  ProgramDayDetail,
  ProgramExerciseDetail,
  ProgramWeekConAvance,
  ProgramWeekDetail,
} from "../types";
import { useRegistro, type EstadoRegistro } from "./registro";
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
