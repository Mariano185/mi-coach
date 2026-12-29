import { html, createRoot, useState, useEffect, useRef } from "./nucleo.js";
import { iniciar, useEstado, poner, leer, irA, escucharRutas, avisar, completarDia, reiniciar, sincronizar } from "./estado.js";
import { Icono, Tiza } from "./piezas.js";
import { Programa, Dia, Ejercicio, Resumen } from "./entrenar.js";
import { Hoy, Nutricion, Cuerpo, Acceso, HojaTrac, HojaIngesta, HojaCuerpo, HojaLevantamiento, HojaAjustes } from "./diario.js";

const NAV = [["hoy", "Hoy"], ["programa", "Programa"], ["nutricion", "Nutrición"], ["cuerpo", "Cuerpo"]];
const PANTALLAS = { hoy: Hoy, programa: Programa, semana: Programa, dia: Dia, ejercicio: Ejercicio, resumen: Resumen, nutricion: Nutricion, cuerpo: Cuerpo, acceso: Acceso };
const HOJAS = { trac: HojaTrac, ingesta: HojaIngesta, cuerpo: HojaCuerpo, levantamiento: HojaLevantamiento, ajustes: HojaAjustes };

function Navegacion({ st, tipo }) {
  const seccion = ["semana", "dia", "ejercicio"].includes(st.ruta.p) ? "programa" : st.ruta.p;
  const botones = NAV.map(([k, l]) => html`<button type="button" key=${k} aria-current=${seccion === k ? "page" : undefined} onClick=${() => irA(k, "plano")}><${Icono} n=${k} /><span>${l}</span></button>`);
  if (tipo === "riel") return html`<nav className="riel" aria-label="Secciones">
    <p className="marca"><i></i>Mi Coach</p>${botones}
    <button type="button" className="riel__fin" onClick=${() => poner({ hoja: { tipo: "ajustes" } })}><${Icono} n="ajustes" /><span>Ajustes</span></button></nav>`;
  return html`<nav className="abajo" aria-label="Secciones">${botones}</nav>`;
}
function Franja({ st }) {
  if (st.versionNueva) return html`<div className="franja" role="status"><span>Hay una versión nueva</span>
    <button type="button" onClick=${() => { poner({ versionNueva: false }); avisar("App actualizada"); }}>Actualizar</button><button type="button" onClick=${() => poner({ versionNueva: false })}>Después</button></div>`;
  if (!st.conexion) return html`<div className="franja franja--mal" role="status"><i></i><span>Sin conexión. Estás viendo tu rutina guardada.</span>
    <button type="button" onClick=${() => { poner({ conexion: true }); sincronizar(); }}>Reintentar</button></div>`;
  return null;
}
function App() {
  const st = useEstado();
  const lienzo = useRef(null);
  useEffect(() => escucharRutas(() => { if (lienzo.current) lienzo.current.scrollTop = 0; }), []);
  const temaHost = useRef(document.documentElement.dataset.theme);
  useEffect(() => {
    const r = document.documentElement;
    if (st.tema === "auto") { if (temaHost.current) r.dataset.theme = temaHost.current; else delete r.dataset.theme; }
    else r.dataset.theme = st.tema === "claro" ? "light" : "dark";
  }, [st.tema]);
  const { p, id } = st.ruta;
  const Pantalla = PANTALLAS[p];
  const solo = p === "acceso" || p === "resumen";
  const Hoj = st.hoja && HOJAS[st.hoja.tipo];
  return html`<div className=${`marco marco--${st.vista}`}>
    <div className="proto"><span>Prototipo con datos de ejemplo</span>
      <div role="group" aria-label="Tamaño de pantalla">${[["escritorio", "Escritorio"], ["telefono", "Teléfono"]].map(([k, l]) => html`<button type="button" key=${k} aria-pressed=${st.vista === k} onClick=${() => poner({ vista: k })}>${l}</button>`)}</div>
      <button type="button" onClick=${completarDia}>Completar el día</button>
      <button type="button" onClick=${reiniciar}>Reiniciar</button></div>
    <div className="app"><div className=${`cuerpo-app cuerpo-app--${p} ${solo ? "solo" : ""}`}>
      ${!solo && html`<${Navegacion} st=${st} tipo="riel" />`}
      <div className="lienzo" ref=${lienzo}><${Franja} st=${st} /><main key=${p === "semana" ? "programa" : `${p}${id ?? ""}`}><${Pantalla} id=${id} /></main></div>
      ${!solo && p !== "ejercicio" && html`<${Navegacion} st=${st} tipo="abajo" />`}
      ${st.aviso && html`<div key=${st.aviso.k} className=${`aviso aviso--${st.aviso.tipo}`} role="status"><${Icono} n=${st.aviso.tipo === "ok" ? "check" : "nubeNo"} t=${18} /><span>${st.aviso.texto}</span>
        ${st.aviso.accion && html`<button type="button" onClick=${() => { st.aviso.accion.fn(); }}>${st.aviso.accion.texto}</button>`}</div>`}
      ${Hoj && html`<${Hoj} key=${st.hoja.tipo + (st.hoja.fecha ?? st.hoja.lev ?? "")} ...${st.hoja} onCerrar=${() => poner({ hoja: null })} />`}
      <${Tiza} /></div></div></div>`;
}

const caliente = window.claude?.hot;
const arrancar = (guardado) => {
  iniciar(guardado);
  caliente?.snapshot?.(() => { const { hoja, aviso, ruta, ...resto } = leer(); return resto; });
  createRoot(document.getElementById("raiz")).render(html`<${App} />`);
};
if (caliente?.ready) caliente.ready(arrancar);
else arrancar(caliente?.data ?? null);
