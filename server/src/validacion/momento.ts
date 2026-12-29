import { esFecha } from "./fecha.js";

// ISO 8601 con zona obligatoria ("Z" o "+hh:mm"): sin zona no se sabe qué instante es.
const INSTANTE = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;

/** Momento en que se cargó algo, según el teléfono (ADR 0004). Devuelve `null` si está mal
 *  formado. Uno futuro es un reloj adelantado: vale "ahora". */
export function momentoDeCarga(v: unknown, ahora: Date = new Date()): Date | null {
  const partes = typeof v === "string" ? INSTANTE.exec(v) : null;
  if (!partes || !esFecha(partes[1])) return null;
  const momento = new Date(v as string);
  if (Number.isNaN(momento.getTime())) return null;
  return momento > ahora ? ahora : momento;
}
