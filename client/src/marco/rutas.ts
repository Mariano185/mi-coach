// Direcciones de la app en un solo lugar. Las viejas (/dashboard, /programs, /weight, /trac)
// siguen andando porque la app instalada y los enlaces guardados las pueden tener.
export const rutas = {
  hoy: "/hoy",
  programa: "/programa",
  semana: (id: number) => `/programa/semanas/${id}`,
  dia: (id: number | string) => `/programa/dias/${id}`,
  resumen: (id: number | string) => `/programa/dias/${id}/resumen`,
  ejercicio: (diaId: number | string, id: number) => `/programa/dias/${diaId}/ejercicios/${id}`,
  nutricion: "/nutricion",
  cuerpo: "/cuerpo",
  ingreso: "/login",
} as const;

const PARTES: Record<string, string> = {
  dashboard: "hoy",
  programs: "programa",
  weeks: "semanas",
  days: "dias",
  exercises: "ejercicios",
  weight: "cuerpo",
};

// Traduce una dirección interna vieja a la nueva y deja igual la que ya es nueva.
// Lo que no sea una dirección interna ("https://…", "//otro") cae en Hoy.
export function traducirRuta(vieja: string | null): string {
  if (!vieja || !vieja.startsWith("/") || vieja.startsWith("//")) return rutas.hoy;
  const [camino, ...resto] = vieja.split(/(?=[?#])/);
  const nuevo = camino
    .split("/")
    .map((parte) => PARTES[parte] ?? parte)
    .join("/");
  return (nuevo === "/" ? rutas.hoy : nuevo) + resto.join("");
}
