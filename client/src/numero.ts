// Armar un formateador cuesta unas 50 veces más que usarlo, y la regla del peso muestra 15 números
// por cada paso del dedo: se arma uno por cantidad de decimales y se reutiliza.
const formatos = new Map<number, Intl.NumberFormat>();
function formato(decimales: number): Intl.NumberFormat {
  let f = formatos.get(decimales);
  if (!f) formatos.set(decimales, (f = new Intl.NumberFormat("es-AR", { maximumFractionDigits: decimales })));
  return f;
}

/** Número como se escribe acá: coma decimal y sin ceros de más. `null` → raya. */
export function num(n: number | null | undefined, decimales = 2): string {
  if (n == null) return "—";
  return formato(decimales).format(n);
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
