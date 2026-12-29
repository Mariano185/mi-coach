// El color de cada básico de competencia, el mismo en toda la app. Acompaña: nunca es la única señal.
const COLORES: Array<[RegExp, string]> = [
  [/squat|sentadilla/i, "var(--sentadilla)"],
  [/bench press|banca/i, "var(--banca)"],
  [/deadlift|peso muerto/i, "var(--muerto)"],
];

/** Por el nombre del ejercicio; de varios, el primero que esté. */
export function colorDeBasico(...nombres: Array<string | null>): string {
  for (const nombre of nombres) {
    const color = COLORES.find(([patron]) => nombre && patron.test(nombre))?.[1];
    if (color) return color;
  }
  return "var(--accion)";
}
