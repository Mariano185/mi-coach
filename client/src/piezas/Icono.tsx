import { memo } from "react";

// Íconos de trazo en una grilla de 24. Heredan el color del texto y son decorativos:
// el nombre accesible lo pone siempre el botón o el enlace que los contiene.
const TRAZOS = {
  hoy: "M2 12h3m14 0h3M5 7v10M8 5v14m8-14v14M19 7v10M8 12h8",
  programa: "M4 6h16M4 12h16M4 18h9",
  nutricion: "M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 12.5V21M17 21v-7c-2 0-3-2-3-5s1.3-6 3-6z",
  cuerpo: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm3 7a4 4 0 0 1 8 0zm4 0 1.5-2.5",
  pasos: "M7 13.5c-1.7 0-2.5-1.6-2.5-4S5.6 4 7.3 4 10 6.2 10 8.5s-1 5-3 5zM5 16.5h4.5v1.5a2.25 2.25 0 0 1-4.5 0zM17 16.5c1.7 0 2.5-1.6 2.5-4S18.4 7 16.7 7 14 9.2 14 11.5s1 5 3 5zM14.5 19.5H19",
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
  lapiz: "M4 20l1-4.2L16.2 4.6a1.4 1.4 0 0 1 2 0l1.2 1.2a1.4 1.4 0 0 1 0 2L8.2 19zM14 7l3 3",
  salir: "M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M10 8l-4 4 4 4m-4-4h9",
} as const;

export type NombreIcono = keyof typeof TRAZOS;

export const Icono = memo(function Icono({ n, t = 22 }: { n: NombreIcono; t?: number }) {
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
});
