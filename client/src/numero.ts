/** Número como se escribe acá: coma decimal y sin ceros de más. `null` → raya. */
export function num(n: number | null | undefined, decimales = 2): string {
  if (n == null) return "—";
  return n.toLocaleString("es-AR", { maximumFractionDigits: decimales });
}
