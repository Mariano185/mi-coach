/** Número como se escribe acá: coma decimal y sin ceros de más. `null` → raya. */
export function num(n: number | null | undefined, decimales = 2): string {
  if (n == null) return "—";
  return n.toLocaleString("es-AR", { maximumFractionDigits: decimales });
}

/** Lo escrito en un campo: acepta coma o punto. "" → `null`; si no es un número → `undefined`. */
export function leerNumero(texto: string): number | null | undefined {
  const t = texto.trim().replace(",", ".");
  if (t === "") return null;
  return /^-?\d*\.?\d+$|^-?\d+\.$/.test(t) ? Number(t) : undefined;
}

export const acotar = (n: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, n));

/** Saca el ruido de sumar decimales (0,1 + 0,2). */
export const redondear = (n: number): number => Math.round(n * 100) / 100;
