// Lecturas del programa con lo cargado en el teléfono ya superpuesto. Las pantallas usan estas
// y no useSWR directo, para que una serie sin enviar se vea igual en todas.
import { useMemo } from "react";
import useSWR, { type SWRResponse } from "swr";
import { swrKeys } from "../swr";
import type { ProgramDayDetail, ProgramExerciseDetail, ProgramWeekDetail } from "../types";
import { useRegistro, type EstadoRegistro } from "./registro";
import { superponerDia, superponerEjercicio, superponerSemana } from "./superponer";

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
