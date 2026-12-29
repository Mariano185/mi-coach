// Perímetros del Registro corporal y su Protocolo de medición (GLOSSARY.md). El mismo
// texto está en el manual del coach (server/src/docs/flujo-semana.md): si cambia uno,
// cambiar el otro.
import type { RegistroCorporal } from "./types";

export const PERIMETROS = [
  {
    clave: "brazo_cm",
    nombre: "Brazo",
    protocolo: "Brazo derecho flexionado y contraído, en el punto más grueso del bíceps.",
  },
  {
    clave: "pierna_cm",
    nombre: "Pierna",
    protocolo: "Muslo derecho, a mitad entre ingle y rodilla, de pie.",
  },
  {
    clave: "abdomen_cm",
    nombre: "Abdomen",
    protocolo: "A la altura del ombligo, relajado, tras exhalar, en ayunas.",
  },
] as const;

export type ClavePerimetro = (typeof PERIMETROS)[number]["clave"];

/** Lo que se midió de un perímetro, de lo más viejo a lo más nuevo: no siempre se miden todos juntos. */
export const mediciones = (registros: RegistroCorporal[], clave: ClavePerimetro) =>
  registros.flatMap((r) => (r[clave] == null ? [] : [{ fecha: r.fecha, cm: r[clave] }]));
