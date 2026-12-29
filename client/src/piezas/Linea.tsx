// Una medida a lo largo del tiempo. Linea se recorre con el dedo, el mouse o las flechas y
// muestra arriba el dato elegido, para que el dedo no lo tape. LineaChica es solo el dibujo.
import { useId, useLayoutEffect, useRef, useState } from "react";
import { diasEntre } from "../fecha";
import { acotar, num, redondear } from "../numero";

export interface PuntoDeLinea {
  fecha: string;
  y: number;
}

interface Marco {
  ancho: number;
  alto: number;
  izq: number;
  der: number;
  arriba: number;
  abajo: number;
}

/** Las fechas van a escala: un mes sin entrenar se ve como un mes. */
function escala(puntos: PuntoDeLinea[], min: number, max: number, m: Marco) {
  const desde = puntos[0].fecha;
  const dias = Math.max(1, diasEntre(desde, puntos[puntos.length - 1].fecha));
  const x = (i: number) =>
    m.izq + (diasEntre(desde, puntos[i].fecha) / dias) * (m.ancho - m.izq - m.der);
  const y = (v: number) =>
    m.arriba + (1 - (v - min) / (max - min || 1)) * (m.alto - m.arriba - m.abajo);
  const trazo = puntos
    .map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.y).toFixed(1)}`)
    .join(" ");
  return { x, y, trazo };
}

/** Marcas del eje en números redondos, tres o cuatro. */
function marcasDeEje(valores: number[]): number[] {
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const justo = Math.max(max - min, 1) / 3;
  const paso = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50].find((p) => p >= justo) ?? 100;
  const desde = Math.floor(min / paso);
  const hasta = Math.max(desde + 1, Math.ceil(max / paso));
  return Array.from({ length: hasta - desde + 1 }, (_, i) => redondear((desde + i) * paso));
}

function fechaDeEje(fecha: string, conAnio: boolean): string {
  const [anio, mes, dia] = fecha.split("-");
  return `${Number(dia)}/${Number(mes)}${conAnio ? `/${anio.slice(2)}` : ""}`;
}

export function LineaChica({ puntos, color }: { puntos: PuntoDeLinea[]; color: string }) {
  if (puntos.length < 2) return null;
  const m = { ancho: 120, alto: 58, izq: 6, der: 6, arriba: 8, abajo: 8 };
  const valores = puntos.map((p) => p.y);
  const { x, y, trazo } = escala(puntos, Math.min(...valores), Math.max(...valores), m);
  const fin = puntos.length - 1;
  return (
    <svg className="linea-chica" viewBox={`0 0 ${m.ancho} ${m.alto}`} aria-hidden="true">
      <path className="linea__trazo" d={trazo} pathLength={1} stroke={color} />
      <circle className="linea__punto" cx={x(fin)} cy={y(puntos[fin].y)} r={4} fill={color} />
    </svg>
  );
}

interface Props<P extends PuntoDeLinea> {
  puntos: P[];
  color: string;
  /** Qué es la medida, para lectores de pantalla. */
  etiqueta: string;
  /** El dato de cada fecha, si la línea es un promedio: se dibuja como puntos sueltos. */
  crudo?: (p: P) => number;
  /** Punto que se marca siempre, con su texto. */
  marca?: { indice: number; texto: string };
  /** Lo que se muestra del punto elegido. */
  detalle: (p: P, i: number) => React.ReactNode;
  /** El mismo dato, dicho en una frase. */
  enPalabras: (p: P, i: number) => string;
}

export function Linea<P extends PuntoDeLinea>({
  puntos,
  color,
  etiqueta,
  crudo,
  marca,
  detalle,
  enPalabras,
}: Props<P>) {
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(340);
  const [tocado, setTocado] = useState<number | null>(null);
  const degrade = useId();

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => setAncho(el.clientWidth || 340);
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  const fin = puntos.length - 1;
  const elegido = tocado == null ? fin : Math.min(tocado, fin);
  const m = { ancho, alto: 210, izq: 38, der: 14, arriba: 26, abajo: 26 };
  const marcas = marcasDeEje(puntos.flatMap((p) => (crudo ? [p.y, crudo(p)] : [p.y])));
  const { x, y, trazo } = escala(puntos, marcas[0], marcas[marcas.length - 1], m);
  const base = m.alto - m.abajo;
  const conAnio = puntos[0].fecha.slice(0, 4) !== puntos[fin].fecha.slice(0, 4);

  function elegirEn(e: React.PointerEvent<SVGSVGElement>) {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let cerca = 0;
    for (let i = 1; i <= fin; i++) if (Math.abs(x(i) - px) < Math.abs(x(cerca) - px)) cerca = i;
    setTocado(cerca);
  }
  function conTeclas(e: React.KeyboardEvent) {
    const destino = {
      ArrowLeft: elegido - 1,
      ArrowDown: elegido - 1,
      ArrowRight: elegido + 1,
      ArrowUp: elegido + 1,
      Home: 0,
      End: fin,
    }[e.key];
    if (destino == null) return;
    e.preventDefault();
    setTocado(acotar(destino, 0, fin));
  }

  const xMarca = marca ? x(marca.indice) : 0;
  return (
    <div className="linea">
      <div className="linea__detalle">{detalle(puntos[elegido], elegido)}</div>
      <div ref={caja}>
        <svg
          width={ancho}
          height={m.alto}
          role="slider"
          tabIndex={0}
          aria-label={etiqueta}
          aria-valuemin={1}
          aria-valuemax={puntos.length}
          aria-valuenow={elegido + 1}
          aria-valuetext={enPalabras(puntos[elegido], elegido)}
          onPointerDown={elegirEn}
          onPointerMove={elegirEn}
          onKeyDown={conTeclas}
        >
          <defs>
            <linearGradient id={degrade} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity={0.2} />
              <stop offset="1" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          {marcas.map((v) => (
            <g key={v}>
              <line className="linea__grilla" x1={m.izq} x2={ancho - m.der} y1={y(v)} y2={y(v)} />
              <text x={m.izq - 8} y={y(v) + 4} textAnchor="end">
                {num(v)}
              </text>
            </g>
          ))}
          <text x={x(0)} y={m.alto - 6}>
            {fechaDeEje(puntos[0].fecha, conAnio)}
          </text>
          {fin > 0 ? (
            <text x={x(fin)} y={m.alto - 6} textAnchor="end">
              {fechaDeEje(puntos[fin].fecha, conAnio)}
            </text>
          ) : null}
          <path d={`${trazo} L${x(fin)} ${base} L${x(0)} ${base}Z`} fill={`url(#${degrade})`} />
          <path className="linea__trazo" d={trazo} pathLength={1} stroke={color} />
          {crudo
            ? puntos.map((p, i) => (
                <circle key={p.fecha} className="linea__crudo" cx={x(i)} cy={y(crudo(p))} r={2.6} />
              ))
            : null}
          <line className="linea__cursor" x1={x(elegido)} x2={x(elegido)} y1={m.arriba} y2={base} />
          {marca ? (
            <g className="linea__marca">
              <circle cx={xMarca} cy={y(puntos[marca.indice].y)} r={7} stroke={color} />
              <text
                x={xMarca}
                y={y(puntos[marca.indice].y) - 13}
                textAnchor={xMarca < 90 ? "start" : xMarca > ancho - 70 ? "end" : "middle"}
              >
                {marca.texto}
              </text>
            </g>
          ) : null}
          <circle
            className="linea__punto"
            cx={x(elegido)}
            cy={y(puntos[elegido].y)}
            r={5}
            fill={color}
          />
        </svg>
      </div>
    </div>
  );
}
