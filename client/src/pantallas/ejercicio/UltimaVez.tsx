import useSWR from "swr";
import { hace, hoyLocal } from "../../fecha";
import { num } from "../../numero";
import { swrKeys } from "../../swr";
import type { ProgresionEjercicio, ProgresionEjercicioSerie } from "../../types";

interface Props {
  exercise_id: number;
  day_id: number;
  /** Fecha del día que se mira; sin fecha, todavía no se entrenó. */
  fecha: string | null;
}

/** La sesión anterior al día que se mira. Lo cargado en ese día no cuenta: es "esta" vez. */
export function sesionAnterior(
  { sesiones }: Pick<ProgresionEjercicio, "sesiones">,
  day_id: number,
  hasta: string
): { fecha: string; series: ProgresionEjercicioSerie[] } | undefined {
  return sesiones
    .filter((s) => s.fecha <= hasta)
    .map((s) => ({ fecha: s.fecha, series: s.series.filter((x) => x.day_id !== day_id) }))
    .filter((s) => s.series.length > 0)
    .pop();
}

export function UltimaVez({ exercise_id, day_id, fecha }: Props) {
  const { data } = useSWR<ProgresionEjercicio>(swrKeys.progresion(exercise_id));
  // Mientras llega lo nuevo, SWR muestra lo del ejercicio anterior.
  if (!data || data.ejercicio.id !== exercise_id) return null;
  const ultima = sesionAnterior(data, day_id, fecha ?? hoyLocal());
  if (!ultima) return null;
  return (
    <section className="bloque">
      <h2 className="bloque__titulo">La última vez, {hace(ultima.fecha)}</h2>
      <ol className="ultima">
        {ultima.series.map((s, i) => (
          <li key={i}>
            <b>
              {s.peso_kg ? `${num(s.peso_kg)} × ` : ""}
              {s.reps}
            </b>
            {s.rpe != null ? ` @${num(s.rpe)}` : ""}
          </li>
        ))}
      </ol>
    </section>
  );
}
