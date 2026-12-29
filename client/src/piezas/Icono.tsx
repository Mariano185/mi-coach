// Íconos de trazo en una grilla de 24. Heredan el color del texto y son decorativos:
// el nombre accesible lo pone siempre el botón o el enlace que los contiene.
const TRAZOS = {
  hoy: "M2 12h3m14 0h3M5 7v10M8 5v14m8-14v14M19 7v10M8 12h8",
  programa: "M4 6h16M4 12h16M4 18h9",
  nutricion: "M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 12.5V21M17 21v-7c-2 0-3-2-3-5s1.3-6 3-6z",
  cuerpo: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm3 7a4 4 0 0 1 8 0zm4 0 1.5-2.5",
  ajustes: "M4 7h9m4 0h3M4 17h3m4 0h9M15 4.5v5m-6 5v5",
  atras: "m15 5-7 7 7 7",
  adelante: "m9 5 7 7-7 7",
  abajo: "m5 9 7 7 7-7",
  mas: "M12 5v14M5 12h14",
  menos: "M5 12h14",
  check: "m5 12.5 4.5 4.5L19 7",
  nube: "M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.2 4.5 4.5 0 0 0 7 18z",
  telefono: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm3 15h2",
  cerrar: "m6 6 12 12M18 6 6 18",
  salir: "M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M10 8l-4 4 4 4m-4-4h9",
} as const;

export type NombreIcono = keyof typeof TRAZOS;

export function Icono({ n, t = 22 }: { n: NombreIcono; t?: number }) {
  return (
    <svg
      className="icono"
      width={t}
      height={t}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={TRAZOS[n]} />
    </svg>
  );
}
