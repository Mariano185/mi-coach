// Piezas visuales reutilizables.
import {
  html, Fragment, useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback,
  num, aNumero, acotar, redondear, reducido, vibrar, useContador, useAncho,
} from "./nucleo.js";

/* ============ Íconos (trazo, 24×24) ============ */
const I = {
  hoy: "M2 12h3M19 12h3M5 7v10M8 5v14M16 5v14M19 7v10M8 12h8",
  programa: "M4 6h16M4 12h16M4 18h9",
  nutricion: "M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 12.5V21M17 21v-7M17 14c-2 0-3-2-3-5s1.3-6 3-6z",
  cuerpo: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 11a4 4 0 0 1 8 0zM12 11l1.5-2.5",
  ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  atras: "M15 5l-7 7 7 7",
  adelante: "M9 5l7 7-7 7",
  abajo: "M5 9l7 7 7-7",
  check: "M5 12.5l4.5 4.5L19 7",
  cerrar: "M6 6l12 12M18 6L6 18",
  mas: "M12 5v14M5 12h14",
  menos: "M5 12h14",
  nube: "M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.2 4.5 4.5 0 0 0 7 18z",
  nubeNo: "M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.2 4.5 4.5 0 0 0 7 18zM12 10.5v3M12 15.6v.1",
  calendario: "M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4",
  lapiz: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3",
  pasos: "M7 4c1.7 0 2.5 2 2.5 4.5S8.7 12 7.5 12 5 11 5 8s.6-4 2-4zM5.5 14h4c0 2-.6 3-2 3s-2-1.2-2-3zM17 7c1.4 0 2 1 2 4s-1.3 4-2.5 4-2-1-2-3.5S15.3 7 17 7zM14.5 17h4c0 1.8-.6 3-2 3s-2-1-2-3z",
  sol: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5",
  salir: "M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M10 8l-4 4 4 4M6 12h9",
  fuego: "M5 19h14M7 19V9M12 19V5M17 19v-7",
};
export const Icono = ({ n, t = 22 }) => html`
  <svg className="icono" width=${t} height=${t} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${I[n]} /></svg>`;

/* ============ Discos y barra ============ */
// Colores y diámetros de los discos calibrados de competencia.
const DISCOS = [
  { kg: 25, alto: 1, ancho: 25, color: "rojo" },
  { kg: 20, alto: 1, ancho: 22, color: "azul" },
  { kg: 15, alto: 0.89, ancho: 19, color: "amarillo" },
  { kg: 10, alto: 0.73, ancho: 16, color: "verde" },
  { kg: 5, alto: 0.52, ancho: 13, color: "blanco" },
  { kg: 2.5, alto: 0.43, ancho: 11, color: "negro" },
  { kg: 1.25, alto: 0.36, ancho: 9, color: "cromo" },
];
const discoDe = (kg) => DISCOS.find((d) => d.kg === kg);
export function discosPorLado(total, barra = 20) {
  let resto = Math.max(0, (total - barra) / 2);
  const lista = [];
  for (const d of DISCOS) while (resto >= d.kg - 1e-9) { lista.push(d.kg); resto -= d.kg; }
  return { lista, resto: Math.round(resto * 100) / 100 };
}
export function textoDiscos(total) {
  if (total < 20) return "Menos que la barra sola (20 kg)";
  const { lista, resto } = discosPorLado(total);
  if (!lista.length) return "Barra sola, 20 kg";
  return `${lista.map((k) => num(k)).join(" + ")} por lado${resto ? `, faltan ${num(resto)}` : ""}`;
}
// Mantiene en pantalla los discos que salen mientras dura su animación.
function useDiscos(lista) {
  const claves = useMemo(() => {
    const n = {};
    return lista.map((kg) => ({ kg, k: `${kg}#${(n[kg] = (n[kg] ?? 0) + 1)}` }));
  }, [lista.join()]);
  const [items, setItems] = useState(claves);
  const montado = useRef(false);
  useEffect(() => {
    if (!montado.current) { montado.current = true; return; }
    const nuevos = new Set(claves.map((c) => c.k));
    setItems((prev) => {
      const salen = prev.filter((p) => !nuevos.has(p.k)).map((p) => ({ ...p, sale: true }));
      return [...claves, ...salen].sort((a, b) => b.kg - a.kg);
    });
    const t = setTimeout(() => setItems(claves), 230);
    return () => clearTimeout(t);
  }, [claves]);
  return items;
}
function Manga({ lista, entrada, espejo }) {
  const items = useDiscos(lista);
  const primera = useRef(true);
  useEffect(() => { primera.current = false; }, []);
  return html`
    <div className=${`manga ${espejo ? "manga--espejo" : ""}`}>
      <div className="manga__tubo"></div>
      <div className="manga__discos">
        ${items.map((it, i) => {
          const d = discoDe(it.kg);
          const anim = it.sale ? "disco--sale" : primera.current && !entrada ? "" : "disco--entra";
          return html`<span key=${it.k} className=${`disco disco--${d.color} ${anim}`}
            style=${{ "--w": d.ancho, "--h": d.alto, "--i": primera.current ? i : 0 }}><i></i></span>`;
        })}
        <span className="cierre"></span>
      </div>
    </div>`;
}
// lado: se ve una punta, el eje sale de la pantalla. completa: barra entera.
export function Barra({ kg, lista: fija, modo = "lado", alto = 150, entrada = true, vt }) {
  const ref = useRef(null);
  const lista = fija ?? discosPorLado(kg).lista;
  const antes = useRef(lista.length);
  useEffect(() => {
    if (antes.current === lista.length || reducido()) return;
    const f = lista.length > antes.current ? 1 : -0.6;
    antes.current = lista.length;
    ref.current?.animate(
      [{ transform: "none" }, { transform: `translate(${-5 * f}px, ${2 * f}px)` }, { transform: `translate(${2 * f}px, -1px)` }, { transform: "none" }],
      { duration: 260, delay: f > 0 ? 130 : 0, easing: "ease-out" });
  }, [lista.length]);
  return html`
    <div className=${`barra barra--${modo}`} ref=${ref} role="img" aria-label=${fija ? "Barra" : textoDiscos(kg)}
      style=${{ "--alto": `${alto}px`, viewTransitionName: vt }}>
      ${modo === "completa" && html`<${Manga} lista=${lista} entrada=${entrada} espejo /><span className="tope"></span>`}
      <div className="eje"></div>
      <span className="tope"></span>
      <${Manga} lista=${lista} entrada=${entrada} />
    </div>`;
}
// Mancuerna: las cabezas crecen con el peso.
export function Mancuerna({ kg, alto = 120 }) {
  const e = 0.42 + acotar(kg / 45, 0, 1) * 0.58;
  const cabeza = html`<span className="cabeza"><i style=${{ "--e": 0.82 }}></i><i></i><i></i><i style=${{ "--e": 0.82 }}></i></span>`;
  return html`<div className="mancuerna" role="img" aria-label=${`Mancuerna de ${num(kg)} kg`} style=${{ "--alto": `${alto}px`, "--esc": e }}>
    ${cabeza}<span className="mango"></span>${cabeza}</div>`;
}
// Pila de placas de polea o máquina: se encienden las que levantás.
export function Pila({ kg, max, alto = 120 }) {
  const n = 14;
  const sel = acotar(Math.round((kg / max) * n), kg > 0 ? 1 : 0, n);
  return html`<div className="pila" role="img" aria-label=${`Pila de placas en ${num(kg)} kg`} style=${{ "--alto": `${alto}px` }}>
    ${Array.from({ length: n }, (_, i) => html`<span key=${i} className=${i < sel ? "on" : ""} style=${{ "--i": i }}>
      ${i === sel - 1 && html`<b className="pin"></b>`}</span>`)}</div>`;
}
export function MiniDiscos({ kg }) {
  return html`<span className="mini-discos" aria-hidden="true">
    ${discosPorLado(kg).lista.map((k, i) => html`<i key=${i} className=${`disco--${discoDe(k).color}`} style=${{ "--h": discoDe(k).alto }}></i>`)}</span>`;
}
export function Implemento({ ej, kg, alto, entrada, vt, modo }) {
  if (ej.implemento === "barra") return html`<${Barra} kg=${kg} alto=${alto} entrada=${entrada} vt=${vt} modo=${modo} />`;
  if (ej.implemento === "mancuerna") return html`<${Mancuerna} kg=${kg} alto=${alto} />`;
  if (ej.implemento === "pila") return html`<${Pila} kg=${kg} max=${Math.max(60, (ej.sets[0].target_peso ?? 0) * 1.6)} alto=${alto} />`;
  return html`<div className="lastre" style=${{ "--alto": `${alto}px` }}>
    ${kg > 0 ? html`<span className="disco-frente"><b>${num(kg)}</b></span>` : html`<p>Peso corporal</p>`}</div>`;
}

/* ============ Cifras ============ */
// El peso de la letra sigue al peso de la barra: cuanto más cerca del máximo, más negra y ancha.
export function estiloCifra(intensidad) {
  const t = acotar((intensidad - 0.3) / 0.6, 0, 1);
  return { fontWeight: Math.round(320 + 560 * t), fontStretch: `${Math.round(96 + 29 * t)}%` };
}
export function Kilos({ kg, intensidad = 0.8, className = "", unidad = "kg" }) {
  const v = useContador(kg);
  return html`<span className=${`cifra ${className}`} style=${estiloCifra(intensidad)}>
    ${num(v === kg ? kg : Math.round(v * 2) / 2)}<small>${unidad}</small></span>`;
}
export function Contador({ v, dec = 0, sufijo }) {
  const x = useContador(v);
  const f = 10 ** dec;
  return html`<${Fragment}>${num(x === v ? v : Math.round(x * f) / f, Math.max(dec, x === v ? 2 : dec))}${sufijo && html`<small>${sufijo}</small>`}<//>`;
}

/* ============ Dial: regla que se arrastra ============ */
const PX = 13;
export function Dial({ valor, paso, min, max, cada = 4, onCambio, etiqueta, unidad = "kg" }) {
  const ref = useRef(null);
  const tira = useRef(null);
  const pos = useRef(valor);
  const raf = useRef(0);
  const g = useRef(null);
  const c = acotar(redondear(valor, paso), min, max);
  const cRef = useRef(c);
  cRef.current = c;
  const pintar = () => {
    if (tira.current) tira.current.style.transform = `translate3d(${((cRef.current - pos.current) / paso) * PX}px,0,0)`;
  };
  const animarA = (destino, ms = 260) => {
    cancelAnimationFrame(raf.current);
    const desde = pos.current, t0 = performance.now();
    if (reducido()) { pos.current = destino; pintar(); return; }
    const f = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      pos.current = desde + (destino - desde) * (1 - Math.pow(1 - p, 3));
      pintar();
      if (p < 1) raf.current = requestAnimationFrame(f);
    };
    raf.current = requestAnimationFrame(f);
  };
  useLayoutEffect(() => {
    pintar();
    if (!g.current && Math.abs(pos.current - valor) > 1e-6) animarA(valor);
  }, [valor]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const emitir = () => {
    const v = acotar(redondear(pos.current, paso), min, max);
    if (Math.abs(v - cRef.current) > 1e-6) { vibrar(4); onCambio(Math.round(v * 100) / 100); }
  };
  const abajo = (e) => {
    cancelAnimationFrame(raf.current);
    ref.current.setPointerCapture(e.pointerId);
    g.current = { x: e.clientX, desde: pos.current, ux: e.clientX, ut: performance.now(), v: 0 };
  };
  const mover = (e) => {
    const d = g.current;
    if (!d) return;
    const t = performance.now();
    d.v = 0.7 * d.v + 0.3 * ((e.clientX - d.ux) / Math.max(1, t - d.ut));
    d.ux = e.clientX; d.ut = t;
    pos.current = acotar(d.desde - ((e.clientX - d.x) / PX) * paso, min - paso, max + paso);
    pintar();
    emitir();
  };
  const arriba = () => {
    const d = g.current;
    if (!d) return;
    g.current = null;
    if (performance.now() - d.ut > 60) d.v = 0; // frenó antes de soltar: sin inercia
    pos.current = acotar(pos.current - ((Math.abs(d.v) > 0.25 ? d.v * 90 : 0) / PX) * paso, min, max);
    emitir();
    animarA(acotar(redondear(pos.current, paso), min, max), 200);
  };
  const tecla = (e) => {
    const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: cada, PageDown: -cada }[e.key];
    if (!k) return;
    e.preventDefault();
    onCambio(acotar(Math.round((c + k * paso) * 100) / 100, min, max));
  };
  const marcas = [];
  for (let i = -26; i <= 26; i++) {
    const v = Math.round((c + i * paso) * 100) / 100;
    if (v < min || v > max) continue;
    const mayor = Math.round(v / paso) % cada === 0;
    marcas.push(html`<i key=${v} className=${mayor ? "mayor" : ""} style=${{ left: `${i * PX}px` }}>${mayor && html`<b>${num(v)}</b>`}</i>`);
  }
  return html`<div className="dial" ref=${ref} role="slider" tabIndex="0" aria-label=${etiqueta} aria-valuemin=${min} aria-valuemax=${max}
      aria-valuenow=${c} aria-valuetext=${`${num(c)} ${unidad}`}
      onPointerDown=${abajo} onPointerMove=${mover} onPointerUp=${arriba} onPointerCancel=${arriba} onKeyDown=${tecla}>
    <div className="dial__tira" ref=${tira}>${marcas}</div><span className="dial__aguja"></span></div>`;
}

/* ============ Número con − y + (mantener apretado repite) ============ */
// inicial: lo que pone el primer toque de − o + si está vacío. onTexto: cada tecla (undefined si no es válido). onFuera: escrito fuera de rango.
export function Paso({ valor, paso = 1, min = 0, max = 999, onCambio, onTexto, onFuera, inicial, etiqueta, vacio = "—", grande, children }) {
  const [txt, setTxt] = useState(null);
  const ref = useRef(valor);
  ref.current = valor;
  const t = useRef(0);
  const sumar = (d) => {
    vibrar(5);
    if (ref.current == null && inicial != null) return onCambio(inicial);
    const base = ref.current ?? (d > 0 ? min - paso : min + paso);
    onCambio(acotar(Math.round((base + d * paso) * 100) / 100, min, max));
  };
  const soltar = () => { clearTimeout(t.current); };
  const apretar = (d) => {
    let ms = 380;
    const rep = () => { sumar(d); ms = Math.max(60, ms * 0.78); t.current = setTimeout(rep, ms); };
    t.current = setTimeout(rep, 420);
  };
  useEffect(() => soltar, []);
  const cerrar = () => {
    if (txt == null) return;
    const v = aNumero(txt);
    setTxt(null);
    if (v === valor || (v == null && valor == null)) return;
    if (v == null) onCambio(null);
    else if (!Number.isFinite(v)) return;
    else if (onFuera && (v < min || v > max)) onFuera(v);
    else onCambio(acotar(v, min, max));
  };
  const escribir = (t) => {
    setTxt(t);
    const v = aNumero(t);
    onTexto?.(v == null ? null : Number.isFinite(v) && v >= min && v <= max ? v : undefined);
  };
  const boton = (d) => html`<button type="button" className="redondo" aria-label=${`${d > 0 ? "Subir" : "Bajar"} ${etiqueta.toLowerCase()}`}
    onClick=${() => sumar(d)} onPointerDown=${() => apretar(d)} onPointerUp=${soltar} onPointerLeave=${soltar} onPointerCancel=${soltar}
    onContextMenu=${(e) => e.preventDefault()}><${Icono} n=${d > 0 ? "mas" : "menos"} /></button>`;
  return html`<div className=${`paso ${grande ? "paso--grande" : ""} ${valor == null ? "paso--vacio" : ""}`}>
    ${boton(-1)}
    <label className="paso__medio">
      <span className="paso__et">${etiqueta}</span>
      <input inputMode="decimal" autoComplete="off" value=${txt ?? (valor == null ? "" : num(valor))} placeholder=${vacio}
        style=${grande ? { ...estiloCifra(grande), "--largo": (txt ?? num(valor)).length } : undefined}
        onFocus=${(e) => { setTxt(valor == null ? "" : num(valor)); const el = e.target; requestAnimationFrame(() => el.select()); }}
        onChange=${(e) => escribir(e.target.value)} onBlur=${cerrar} onKeyDown=${(e) => {
          if (e.key !== "Enter") return;
          const otro = e.target.closest(".paso").nextElementSibling?.querySelector?.("input");
          if (otro) otro.focus(); else e.target.blur();
        }} />
    </label>
    ${boton(1)}${children}</div>`;
}

/* ============ Luces de juez ============ */
export function Luces({ sets, actual, onTocar, hecha }) {
  const hechas = sets.filter(hecha).length;
  return html`<span className="luces" role="img" aria-label=${`${hechas} de ${sets.length} series hechas`}>
    ${sets.map((s) => html`<i key=${s.id} className=${`${hecha(s) ? "on" : ""} ${s.id === actual ? "actual" : ""}`}></i>`)}</span>`;
}

/* ============ Aro de avance (disco visto de frente) ============ */
export function Aro({ pct, tam = 56, grosor = 6, color = "var(--accion)", children }) {
  const r = (tam - grosor) / 2, c = 2 * Math.PI * r;
  const [p, setP] = useState(reducido() ? pct : 0);
  useEffect(() => { const t = requestAnimationFrame(() => setP(pct)); return () => cancelAnimationFrame(t); }, [pct]);
  return html`<span className="aro" style=${{ width: tam, height: tam }}>
    <svg width=${tam} height=${tam} aria-hidden="true">
      <circle cx=${tam / 2} cy=${tam / 2} r=${r} fill="none" stroke="var(--sup3)" strokeWidth=${grosor} />
      ${pct > 0 && html`<circle className="aro__arco" cx=${tam / 2} cy=${tam / 2} r=${r} fill="none" stroke=${color} strokeWidth=${grosor}
        strokeLinecap=${pct >= 1 ? "butt" : "round"} strokeDasharray=${c} strokeDashoffset=${c * (1 - Math.min(1, p))} transform=${`rotate(-90 ${tam / 2} ${tam / 2})`} />`}
    </svg><span className="aro__dentro">${children}</span></span>`;
}

/* ============ Línea en el tiempo, con cursor ============ */
export function Linea({ puntos, color, alto = 190, dec = 1, unidad = "kg", referencia, crudos, tooltip, etiqueta, chica }) {
  const [ref, ancho] = useAncho();
  const [sel, setSel] = useState(null);
  const id = useMemo(() => `g${Math.random().toString(36).slice(2, 8)}`, []);
  if (!puntos.length) return html`<p className="vacio" ref=${ref}>Sin datos para graficar todavía.</p>`;
  const m = chica ? { l: 2, r: 8, t: 8, b: 4 } : { l: 36, r: 14, t: 14, b: 24 };
  const dia = (f) => Date.UTC(...f.split("-").map((x, i) => (i === 1 ? x - 1 : Number(x)))) / 864e5;
  const xs = puntos.map((p) => dia(p.fecha));
  const x0 = xs[0], x1 = Math.max(xs[xs.length - 1], x0 + 1);
  const todos = [...puntos.map((p) => p.y), ...(crudos ? puntos.map((p) => p.crudo) : []), ...(referencia && !chica ? [referencia.y] : [])];
  let y0 = Math.min(...todos), y1 = Math.max(...todos);
  const bruto = Math.max(y1 - y0, 1) / 3;
  const pasoY = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50].find((s) => s >= bruto) ?? 100;
  if (chica) { const h = (y1 - y0) * 0.12 || 1; y0 -= h; y1 += h; }
  else { y0 = Math.floor(y0 / pasoY) * pasoY; y1 = Math.ceil(y1 / pasoY) * pasoY; }
  const W = Math.max(ancho, 40);
  const X = (i) => m.l + ((xs[i] - x0) / (x1 - x0)) * (W - m.l - m.r);
  const Y = (v) => m.t + (1 - (v - y0) / (y1 - y0)) * (alto - m.t - m.b);
  const d = puntos.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(" ");
  const fin = puntos.length - 1;
  const ticks = [];
  if (!chica) for (let v = y0; v <= y1 + 1e-6; v += pasoY) ticks.push(Math.round(v * 100) / 100);
  const mover = (e) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let mejor = 0;
    for (let i = 1; i < puntos.length; i++) if (Math.abs(X(i) - px) < Math.abs(X(mejor) - px)) mejor = i;
    setSel(mejor);
  };
  const tecla = (e) => {
    const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (k) { e.preventDefault(); setSel((s) => acotar((s ?? fin) + k, 0, fin)); }
  };
  const eti = (f) => { const [, mm, dd] = f.split("-"); return `${Number(dd)}/${Number(mm)}`; };
  const marcasX = chica ? [] : [0, Math.floor(fin / 2), fin].filter((v, i, a) => a.indexOf(v) === i);
  const interactivo = chica ? {} : {
    onPointerMove: mover, onPointerDown: mover, onPointerLeave: () => setSel(null), onBlur: () => setSel(null),
    onKeyDown: tecla, tabIndex: 0,
  };
  return html`<div className=${`linea ${chica ? "linea--chica" : ""}`} ref=${ref} style=${{ height: alto }}>
    ${ancho > 0 && html`<svg width=${W} height=${alto} role="img" aria-label=${etiqueta} ...${interactivo}>
      <defs><linearGradient id=${id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor=${color} stopOpacity=".2" /><stop offset="1" stopColor=${color} stopOpacity="0" /></linearGradient></defs>
      ${ticks.map((v) => html`<g key=${v}><line className="grilla" x1=${m.l} x2=${W - m.r} y1=${Y(v)} y2=${Y(v)} /><text className="eje-t" x=${m.l - 8} y=${Y(v) + 4} textAnchor="end">${num(v, 1)}</text></g>`)}
      ${marcasX.map((i) => html`<text key=${i} className="eje-t" x=${X(i)} y=${alto - 5} textAnchor=${i === 0 ? "start" : i === fin ? "end" : "middle"}>${eti(puntos[i].fecha)}</text>`)}
      <path className="linea__area" d=${`${d} L${X(fin)} ${alto - m.b} L${X(0)} ${alto - m.b}Z`} fill=${`url(#${id})`} />
      ${referencia && !chica && html`<line className="refe" x1=${m.l} x2=${W - m.r} y1=${Y(referencia.y)} y2=${Y(referencia.y)} />
        <text className="refe-t" x=${m.l + 4} y=${Y(referencia.y) - 6}>${referencia.texto}</text>`}
      ${crudos && puntos.map((p, i) => html`<circle key=${i} className="crudo" cx=${X(i)} cy=${Y(p.crudo)} r="2.6" />`)}
      <path className="linea__trazo" pathLength="1" d=${d} stroke=${color} />
      <circle className="linea__fin" cx=${X(fin)} cy=${Y(puntos[fin].y)} r=${chica ? 4 : 5} fill=${color} />
      ${sel != null && html`<line className="cursor" x1=${X(sel)} x2=${X(sel)} y1=${m.t} y2=${alto - m.b} /><circle className="linea__fin" cx=${X(sel)} cy=${Y(puntos[sel].y)} r="6" fill=${color} />`}
    </svg>`}
    ${sel != null && html`<div className="globo" style=${{ left: acotar(X(sel), 74, W - 74), top: Math.max(0, Y(puntos[sel].y) - 12) }}>
      ${tooltip ? tooltip(puntos[sel]) : html`<b>${num(puntos[sel].y, dec)} ${unidad}</b><span>${eti(puntos[sel].fecha)}</span>`}</div>`}
  </div>`;
}

/* ============ Cinta métrica (perímetros) ============ */
const CM = 34;
export function Cinta({ valor, previo }) {
  const [v, setV] = useState(previo ?? valor);
  useEffect(() => { const t = setTimeout(() => setV(valor), 120); return () => clearTimeout(t); }, [valor]);
  const base = Math.round(valor);
  const marcas = [];
  for (let mm = (base - 9) * 10; mm <= (base + 9) * 10; mm += 5) {
    const cm = mm / 10;
    marcas.push(html`<i key=${mm} className=${mm % 10 === 0 ? "cm" : ""} style=${{ left: `${(cm - base) * CM}px` }}>${mm % 10 === 0 && html`<b>${cm}</b>`}</i>`);
  }
  return html`<div className="cinta" aria-hidden="true">
    <div className="cinta__tira" style=${{ transform: `translateX(${(base - v) * CM}px)` }}>${marcas}
      ${previo != null && previo !== valor && html`<u style=${{ left: `${(previo - base) * CM}px` }}></u>`}</div>
    <span className="cinta__aguja"></span></div>`;
}

/* ============ Texto del coach ============ */
function enLinea(t) {
  return t.split(/(\*\*.+?\*\*)/g).map((p, i) => (p.startsWith("**") ? html`<strong key=${i}>${p.slice(2, -2)}</strong>` : p));
}
export function Notas({ texto }) {
  const lineas = texto.split("\n").map((l) => l.trim()).filter(Boolean);
  const items = lineas.filter((l) => l.startsWith("-"));
  return html`<div className="notas">
    ${lineas.filter((l) => !l.startsWith("-")).map((p, i) => html`<p key=${i}>${enLinea(p)}</p>`)}
    ${items.length > 0 && html`<ul>${items.map((l, i) => html`<li key=${i}>${enLinea(l.replace(/^-\s*/, ""))}</li>`)}</ul>`}</div>`;
}
export function Plegable({ titulo, resumen, abierto = false, children }) {
  const [ab, setAb] = useState(abierto);
  return html`<div className=${`plegable ${ab ? "abierto" : ""}`}>
    <button type="button" className="plegable__cab" aria-expanded=${ab} onClick=${() => setAb(!ab)}>
      <span><b>${titulo}</b>${resumen && html`<em>${resumen}</em>`}</span><${Icono} n="abajo" t=${18} /></button>
    <div className="plegable__cuerpo" inert=${ab ? undefined : ""}><div>${children}</div></div></div>`;
}

/* ============ Hoja: sube desde abajo en el teléfono, entra de costado en escritorio ============ */
export function Hoja({ titulo, onCerrar, children, pie }) {
  const [sale, setSale] = useState(false);
  const ref = useRef(null);
  const g = useRef(null);
  const cerrar = useCallback(() => {
    setSale(true);
    setTimeout(onCerrar, reducido() ? 0 : 220);
  }, [onCerrar]);
  useEffect(() => {
    const antes = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => antes?.focus?.({ preventScroll: true });
  }, []);
  const tecla = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); cerrar(); }
    if (e.key !== "Tab") return;
    const f = [...ref.current.querySelectorAll("button,input,textarea,select,[tabindex='0']")].filter((x) => !x.disabled && x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === ref.current)) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  };
  const abajo = (e) => { if (!e.target.closest("button")) { g.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); } };
  const mover = (e) => { if (g.current != null) ref.current.style.translate = `0 ${Math.max(0, e.clientY - g.current)}px`; };
  const arriba = (e) => {
    if (g.current == null) return;
    const dy = e.clientY - g.current;
    g.current = null;
    if (dy > 90) cerrar(); else ref.current.style.translate = "";
  };
  return html`<div className=${`hoja-fondo ${sale ? "sale" : ""}`} onClick=${(e) => e.target === e.currentTarget && cerrar()}>
    <section className="hoja" role="dialog" aria-modal="true" aria-label=${titulo} tabIndex="-1" ref=${ref} onKeyDown=${tecla}>
      <header className="hoja__cab" onPointerDown=${abajo} onPointerMove=${mover} onPointerUp=${arriba} onPointerCancel=${arriba}>
        <span className="hoja__agarre" aria-hidden="true"></span><h2>${titulo}</h2>
        <button type="button" className="redondo redondo--chico" aria-label="Cerrar" onClick=${cerrar}><${Icono} n="cerrar" t=${18} /></button></header>
      <div className="hoja__cuerpo">${typeof children === "function" ? children(cerrar) : children}</div>
      ${pie && html`<footer className="hoja__pie">${typeof pie === "function" ? pie(cerrar) : pie}</footer>`}
    </section></div>`;
}

/* ============ Magnesio: nube de partículas ============ */
let lienzo = null;
export function Tiza() {
  const ref = useRef(null);
  useEffect(() => { lienzo = ref.current; return () => { lienzo = null; }; }, []);
  return html`<canvas className="tiza" ref=${ref} aria-hidden="true"></canvas>`;
}
let vivas = [];
let raf = 0;
export function soplarTiza(el, cantidad = 40) {
  if (!lienzo || !el || reducido()) return;
  const m = lienzo.getBoundingClientRect(), b = el.getBoundingClientRect(), k = Math.min(2, devicePixelRatio);
  if (lienzo.width !== Math.round(m.width * k)) { lienzo.width = Math.round(m.width * k); lienzo.height = Math.round(m.height * k); }
  for (let i = 0; i < cantidad; i++) {
    const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 3.4;
    vivas.push({ x: b.left - m.left + b.width * (0.2 + Math.random() * 0.6), y: b.top - m.top + b.height * (0.3 + Math.random() * 0.4),
      vx: Math.cos(a) * v * 1.6, vy: Math.sin(a) * v - 1.2, r: 1 + Math.random() * 11, vida: 1, cae: 0.012 + Math.random() * 0.018 });
  }
  const c = lienzo.getContext("2d");
  const cuadro = () => {
    if (!lienzo) { raf = 0; vivas = []; return; }
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, m.width, m.height);
    vivas = vivas.filter((p) => p.vida > 0);
    for (const p of vivas) {
      p.x += p.vx; p.y += p.vy; p.vx *= 0.95; p.vy = p.vy * 0.95 + 0.03; p.r += 0.22; p.vida -= p.cae;
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      g.addColorStop(0, `rgba(238,236,230,${0.5 * Math.max(0, p.vida)})`);
      g.addColorStop(1, "rgba(238,236,230,0)");
      c.fillStyle = g;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
    }
    raf = vivas.length ? requestAnimationFrame(cuadro) : 0;
  };
  if (!raf) raf = requestAnimationFrame(cuadro);
}
