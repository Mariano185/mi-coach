// Los siete ítems del Trac y qué quiere decir cada valor, del 1 (peor) al 5 (mejor).
import type { TracEntry } from "./types";

export type ClaveTrac = Exclude<keyof TracEntry, "id" | "fecha" | "creado_en" | "actualizado_en">;

export interface ItemTrac {
  clave: ClaveTrac;
  nombre: string;
  corto: string;
  opciones: [string, string, string, string, string];
}

const FATIGA: ItemTrac["opciones"] = [
  "Fatiga severa, muy incómoda",
  "Fatiga significativa, incómoda",
  "Fatiga moderada, perceptible pero manejable",
  "Leve fatiga, apenas perceptible",
  "Sin fatiga ni rigidez",
];

export const TRAC: Array<{ grupo: string; items: ItemTrac[] }> = [
  {
    grupo: "Dolor muscular",
    items: [
      { clave: "fatiga_pierna", nombre: "Fatiga de pierna", corto: "Pierna", opciones: FATIGA },
      { clave: "fatiga_empuje", nombre: "Fatiga de empuje", corto: "Empuje", opciones: FATIGA },
      { clave: "fatiga_traccion", nombre: "Fatiga de tracción", corto: "Tracción", opciones: FATIGA },
    ],
  },
  {
    grupo: "Recuperación",
    items: [
      {
        // Cómo siente el atleta que durmió, no horas. Hasta noviembre de 2026 este mismo valor
        // era "descanso/alimentación"; la comida ahora va en la Ingesta diaria.
        clave: "sueno",
        nombre: "Sueño",
        corto: "Sueño",
        opciones: ["Dormí muy mal", "Dormí mal", "Dormí aceptable", "Dormí bien", "Dormí muy bien"],
      },
      {
        clave: "recuperacion",
        nombre: "Recuperación",
        corto: "Recup.",
        opciones: [
          "Completamente exhausto",
          "Muy cansado",
          "Algo cansado",
          "Moderadamente fresco",
          "Muy fresco",
        ],
      },
      {
        // No confundir con sessions.motivacion: otra tabla y escala de 1 a 10.
        clave: "motivacion",
        nombre: "Motivación",
        corto: "Motiv.",
        opciones: [
          "Sin motivación",
          "Ligeramente motivado",
          "Algo motivado",
          "Moderadamente motivado",
          "Muy motivado",
        ],
      },
      {
        clave: "tecnica",
        nombre: "Técnica",
        corto: "Técnica",
        opciones: [
          "Muy incómodo técnicamente",
          "Un poco incómodo técnicamente",
          "Algo cómodo técnicamente",
          "Mayormente cómodo técnicamente",
          "Muy cómodo técnicamente",
        ],
      },
    ],
  },
];

export const ITEMS_TRAC = TRAC.flatMap((g) => g.items);
