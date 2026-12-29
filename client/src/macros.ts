// Los macros de la Ingesta diaria. El color es el de su disco en la barra de carga.
export const MACROS = [
  { clave: "proteina_g", nombre: "Proteína", kcalPorGramo: 4, color: "var(--sentadilla)" },
  { clave: "carbohidratos_g", nombre: "Carbohidratos", kcalPorGramo: 4, color: "var(--disco-20)" },
  { clave: "grasas_g", nombre: "Grasas", kcalPorGramo: 9, color: "var(--disco-15)" },
] as const;

export type ClaveMacro = (typeof MACROS)[number]["clave"];

export const kcalDeMacros = (gramos: Record<ClaveMacro, number>): number =>
  MACROS.reduce((suma, m) => suma + gramos[m.clave] * m.kcalPorGramo, 0);

/** Los redondeos de MyFitnessPal explican una diferencia chica; una mayor suele ser un error de tipeo. */
export const cierranConLasKcal = (deMacros: number, kcal: number): boolean =>
  Math.abs(deMacros - kcal) <= Math.max(60, kcal * 0.05);
