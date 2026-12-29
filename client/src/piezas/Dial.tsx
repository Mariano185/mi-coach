// Regla que se arrastra para ajustar el peso. Es un atajo para el dedo: con teclado y lector de
// pantalla están el campo y sus botones, así que queda afuera de los dos.
import { useEffect, useLayoutEffect, useRef, type PointerEvent } from "react";
import { reducido } from "../marco/transicion";
import { acotar, num, redondear } from "../numero";

const PX = 13; // de marca a marca
const MARCAS = 26; // a cada lado

interface Gesto {
  x: number;
  desde: number;
  ultimaX: number;
  ultimaT: number;
  velocidad: number;
}

export function Dial({
  valor,
  paso,
  max,
  cada = 4,
  onCambio,
}: {
  valor: number;
  paso: number;
  max: number;
  /** Cada cuántas marcas va una con su número. */
  cada?: number;
  onCambio: (v: number) => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const tira = useRef<HTMLDivElement>(null);
  const pos = useRef(valor); // lo que marca la aguja: sigue al dedo, entre marca y marca
  const gesto = useRef<Gesto | null>(null);
  const cuadro = useRef(0);
  const actual = useRef(valor);
  actual.current = valor;

  const dibujar = () => {
    if (tira.current) {
      tira.current.style.transform = `translate3d(${((actual.current - pos.current) / paso) * PX}px,0,0)`;
    }
  };

  function irA(destino: number) {
    cancelAnimationFrame(cuadro.current);
    const desde = pos.current;
    const inicio = performance.now();
    const paso = (t: number) => {
      const p = reducido() ? 1 : acotar((t - inicio) / 240, 0, 1);
      pos.current = desde + (destino - desde) * (1 - (1 - p) ** 3);
      dibujar();
      if (p < 1) cuadro.current = requestAnimationFrame(paso);
    };
    cuadro.current = requestAnimationFrame(paso);
  }

  useLayoutEffect(() => {
    dibujar();
    if (!gesto.current && pos.current !== valor) irA(valor);
  }, [valor, paso]);
  useEffect(() => () => cancelAnimationFrame(cuadro.current), []);

  // Se mueve de a un paso desde el peso que había, aunque no fuera múltiplo: 92,5 → 97,5.
  const cercano = (base: number) =>
    acotar(redondear(base + Math.round((pos.current - base) / paso) * paso), 0, max);
  const emitir = () => {
    const v = cercano(actual.current);
    if (v !== actual.current) onCambio(v);
  };

  function apretar(e: PointerEvent) {
    cancelAnimationFrame(cuadro.current);
    caja.current?.setPointerCapture(e.pointerId);
    gesto.current = {
      x: e.clientX,
      desde: pos.current,
      ultimaX: e.clientX,
      ultimaT: performance.now(),
      velocidad: 0,
    };
  }
  function mover(e: PointerEvent) {
    const g = gesto.current;
    if (!g) return;
    const t = performance.now();
    g.velocidad = 0.7 * g.velocidad + 0.3 * ((e.clientX - g.ultimaX) / Math.max(1, t - g.ultimaT));
    g.ultimaX = e.clientX;
    g.ultimaT = t;
    pos.current = acotar(g.desde - ((e.clientX - g.x) / PX) * paso, 0, max);
    dibujar();
    emitir();
  }
  function soltar() {
    const g = gesto.current;
    if (!g) return;
    gesto.current = null;
    // Si venía rápido sigue un poco; si frenó antes de soltar, queda donde está.
    const lanzado = performance.now() - g.ultimaT < 60 && Math.abs(g.velocidad) > 0.25;
    if (lanzado) pos.current = acotar(pos.current - ((g.velocidad * 90) / PX) * paso, 0, max);
    const destino = cercano(actual.current);
    emitir();
    irA(destino);
  }

  const marcas = [];
  for (let i = -MARCAS; i <= MARCAS; i++) {
    const v = redondear(valor + i * paso);
    if (v < 0 || v > max) continue;
    // El margen es por los decimales: 84,3 / 0,1 da 842,99…
    const mayor = Math.floor(v / paso + 1e-6) % cada === 0;
    marcas.push(
      <i key={v} className={mayor ? "mayor" : undefined} style={{ left: i * PX }}>
        {mayor ? <b>{num(v)}</b> : null}
      </i>
    );
  }
  return (
    <div
      ref={caja}
      className="dial"
      aria-hidden="true"
      onPointerDown={apretar}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
    >
      <div ref={tira} className="dial__tira">
        {marcas}
      </div>
      <span className="dial__aguja" />
    </div>
  );
}
