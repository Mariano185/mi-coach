// "Ahora" del atleta: fecha y hora en SU zona horaria, sin depender del reloj del host.
//
// Antes se usaba getHours()/getDate(), que leen la zona del proceso Node. Si el servicio
// arrancaba sin TZ (host en UTC), hora_inicio/hora_fin quedaban 3 h adelantadas y una sesión
// nocturna caía en la fecha del día siguiente. Con Intl + timeZone explícito el resultado
// es el mismo corra donde corra el server.
//
// La zona sale de TZ si está seteada (así lo documenta mi-coach.service) y, si falta, cae a
// Argentina en vez de a UTC: el olvido más probable es no setearla, no setear otra.
export const ZONA_HORARIA = process.env.TZ || "America/Argentina/Buenos_Aires";

// en-CA con hourCycle h23 da partes numéricas con ceros ("2026-12-03", "08:05:09");
// formatToParts evita depender del formato final de la cadena.
const formato = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_HORARIA, // RangeError al arrancar si la zona es inválida: falla temprano.
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Fecha (YYYY-MM-DD) y hora (HH:MM:SS) en la zona del atleta. `d` = ahora por defecto. */
export function ahoraLocal(d: Date = new Date()): { fecha: string; hora: string } {
  const p: Record<string, string> = {};
  for (const { type, value } of formato.formatToParts(d)) p[type] = value;
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}:${p.second}` };
}
