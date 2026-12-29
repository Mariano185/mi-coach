// Fecha LOCAL de hoy en YYYY-MM-DD. No toISOString(): de noche en UTC−3 la fecha UTC ya
// es mañana, y las cargas por fecha (Ingesta diaria, Registro corporal) se hacen al cerrar el día.
export const hoyLocal = (): string => fechaLocal(new Date());

export function fechaLocal(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// Hora local HH:MM:SS, como la guarda el server.
export function horaLocal(d: Date): string {
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

/** "mié 23 dic", o "mié 23 dic 2025" si no es de este año. */
export function fechaCorta(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00`);
  const parte = (o: Intl.DateTimeFormatOptions) =>
    d.toLocaleDateString("es-AR", o).replace(".", "");
  const anio = d.getFullYear() === new Date().getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${parte({ weekday: "short" })} ${d.getDate()} ${parte({ month: "short" })}${anio}`;
}

/** "Martes 29 de diciembre". */
export function fechaLarga(fecha: string): string {
  const texto = new Date(`${fecha}T12:00:00`)
    .toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })
    .replace(",", "");
  return texto[0].toUpperCase() + texto.slice(1);
}

/** La fecha que está `n` días después (o antes, si es negativo). */
export function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() + n);
  return fechaLocal(d);
}

// Días de calendario de `desde` a `hasta`. En UTC, para que un cambio de hora no sume ni reste.
export const diasEntre = (desde: string, hasta: string): number =>
  Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000);

/** "hoy", "ayer", "hace 7 días", "hace 5 semanas". */
export function hace(fecha: string, hoy = hoyLocal()): string {
  const dias = diasEntre(fecha, hoy);
  if (dias <= 0) return "hoy";
  if (dias === 1) return "ayer";
  return dias < 21 ? `hace ${dias} días` : `hace ${Math.round(dias / 7)} semanas`;
}

/** La fecha pedida en una dirección, o la de hoy si falta, está mal escrita o todavía no llegó. */
export function fechaPasada(pedida: string | null): string {
  const hoy = hoyLocal();
  if (!pedida || !/^\d{4}-\d{2}-\d{2}$/.test(pedida) || pedida > hoy) return hoy;
  return sumarDias(pedida, 0) === pedida ? pedida : hoy;
}
