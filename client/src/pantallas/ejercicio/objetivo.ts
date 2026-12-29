import { num } from "../../numero";
import type { ProgramExerciseDetail, ProgramSet } from "../../types";

type Textos = Pick<ProgramExerciseDetail, "reps_text" | "carga_text" | "rpe_text">;
type Numeros = Pick<ProgramSet, "target_peso" | "target_reps" | "target_rpe">;

const conAlgo = (t: string | null): string | null => {
  const limpio = t?.trim();
  return limpio && !/^[-—–]+$/.test(limpio) ? limpio : null;
};

/** Lo que pidió el coach, para leer: "100 kg × 5 a RPE 8", o sus textos donde no puso números. */
export function textoObjetivo(s: Numeros, ej: Textos): string {
  const rpe = s.target_rpe != null ? num(s.target_rpe) : conAlgo(ej.rpe_text);
  // Un peso 0 es "con el peso del cuerpo": lo dice mejor el texto del coach.
  if (s.target_peso && s.target_reps != null) {
    return `${num(s.target_peso)} kg × ${s.target_reps}${rpe ? ` a RPE ${rpe}` : ""}`;
  }
  const reps = s.target_reps != null ? `${s.target_reps} reps` : conAlgo(ej.reps_text);
  const carga = s.target_peso ? `${num(s.target_peso)} kg` : conAlgo(ej.carga_text);
  return [reps, carga, rpe && `RPE ${rpe}`].filter(Boolean).join(", ") || "sin objetivo";
}

/** El coach pidió RPE si la serie lo trae como número o el ejercicio en su texto. */
export const pideRpe = (s: Numeros, ej: Textos): boolean =>
  s.target_rpe != null || conAlgo(ej.rpe_text) !== null;

const primerNumero = (t: string | null | undefined): number | null => {
  const m = t?.match(/\d+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(",", ".")) : null;
};

/** Reps con las que arranca un campo vacío: las de la serie, o las del texto ("3×8-12" → 8). */
export const repsIniciales = (s: Numeros, ej: Textos): number | null =>
  s.target_reps ?? primerNumero(ej.reps_text?.split(/[x×]/i).pop());

export const rpeInicial = (s: Numeros, ej: Textos): number | null =>
  s.target_rpe ?? primerNumero(ej.rpe_text);

/** Lo mismo para la tabla, donde entra poco: "100 × 5 @8", o las reps que escribió el coach. */
export function objetivoCorto(s: Numeros, ej: Textos): { principal: string; rpe: string | null } {
  if (s.target_reps == null) return { principal: conAlgo(ej.reps_text) ?? "—", rpe: null };
  return {
    principal: `${s.target_peso ? `${num(s.target_peso)} × ` : ""}${s.target_reps}`,
    rpe: s.target_rpe != null ? num(s.target_rpe) : null,
  };
}

/** Qué se pidió, para el pie de cada campo. */
export const pieReps = (s: Numeros, ej: Textos): string | undefined => {
  const reps = s.target_reps ?? conAlgo(ej.reps_text);
  return reps == null ? undefined : `objetivo ${reps}`;
};
export const pieRpe = (s: Numeros, ej: Textos): string => {
  const rpe = s.target_rpe != null ? num(s.target_rpe) : conAlgo(ej.rpe_text);
  return rpe == null ? "opcional" : `objetivo ${rpe}`;
};
