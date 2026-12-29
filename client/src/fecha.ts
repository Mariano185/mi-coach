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
