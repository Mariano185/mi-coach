// Base compartida: React + htm (JSX sin build), fechas, formatos y movimiento.
// Al portar al cliente real, cada html`…` pasa a JSX casi textual.
export const {
  createElement, Fragment, useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback,
  useSyncExternalStore,
} = window.React;
export const { createRoot, flushSync } = window.ReactDOM;
export const html = window.htm.bind(createElement);

/* ---------- Fechas (siempre YYYY-MM-DD en hora local) ---------- */
export function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const hoyLocal = () => iso(new Date());
export function aFecha(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function sumarDias(s, n) {
  const d = aFecha(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}
export function difDias(a, b) {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);
}
export function hace(fecha) {
  const n = difDias(hoyLocal(), fecha);
  if (n <= 0) return "hoy";
  if (n === 1) return "ayer";
  return `hace ${n} días`;
}
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function fechaLarga(s) {
  const d = aFecha(s);
  return mayus(`${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`);
}
export function fechaCorta(s) {
  const d = aFecha(s);
  return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
}
export const diaSemana = (s) => DIAS[aFecha(s).getDay()].slice(0, 3);
export const horaAhora = () => new Date().toTimeString().slice(0, 5);

/* ---------- Números ---------- */
export function num(n, dec = 2) {
  if (n == null) return "—";
  return n.toLocaleString("es-AR", { maximumFractionDigits: dec, useGrouping: "always" });
}
// Acepta coma decimal. "" → null, texto inválido → NaN.
export function aNumero(raw) {
  const t = String(raw).trim();
  return t === "" ? null : Number(t.replace(",", "."));
}
export const acotar = (v, a, b) => Math.min(b, Math.max(a, v));
export const redondear = (v, paso) => Math.round(v / paso) * paso;

/* ---------- Movimiento ---------- */
export const reducido = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export function vibrar(ms) {
  try { navigator.vibrate?.(ms); } catch { /* iOS no lo tiene */ }
}
// Cambio de pantalla con View Transitions; sin soporte, cambia directo.
export function transicion(fn, dir = "adelante") {
  if (!document.startViewTransition || reducido() || document.hidden) return fn();
  const raiz = document.documentElement;
  raiz.dataset.dir = dir;
  const t = document.startViewTransition(() => flushSync(fn));
  t.ready.catch(() => {});
  t.finished.catch(() => {}).finally(() => { delete raiz.dataset.dir; });
}
// Anima un número desde el valor anterior hasta el nuevo.
export function useContador(valor, ms = 700) {
  const [v, setV] = useState(valor);
  const previo = useRef(null);
  useEffect(() => {
    const desde = previo.current ?? valor * 0.82;
    previo.current = valor;
    if (reducido() || document.hidden || desde === valor) { setV(valor); return; }
    let raf;
    const t0 = performance.now();
    const paso = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(desde + (valor - desde) * (1 - Math.pow(1 - p, 4)));
      if (p < 1) raf = requestAnimationFrame(paso);
      else setV(valor);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [valor, ms]);
  return v;
}
// Ancho real de un elemento, para dibujar gráficos con texto nítido.
export function useAncho() {
  const ref = useRef(null);
  const [ancho, setAncho] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setAncho(el.clientWidth);
    const ro = new ResizeObserver(() => setAncho(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, ancho];
}
