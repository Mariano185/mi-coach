// Hoy, Nutrición, Cuerpo, Trac, Ajustes y Acceso.
import {
  html, Fragment, useState, useEffect, useRef, useMemo,
  num, aNumero, fechaLarga, fechaCorta, diaSemana, hace, hoyLocal, sumarDias, difDias, acotar, vibrar,
} from "./nucleo.js";
import { TRAC, TRAC_ITEMS, PERIMETROS, MACROS } from "./datos.js";
import {
  useEstado, poner, irA, avisar, avance, semanaActual, diaQueToca, proximaSerie, basicos, volumenSemanal, objetivoPara,
  tendenciaPeso, sincronizar, completarDia, reiniciar, leer,
} from "./estado.js";
import { Icono, Barra, Kilos, Contador, Aro, Linea, Cinta, Dial, Paso, Notas, Hoja, estiloCifra } from "./piezas.js";
import { minutos } from "./entrenar.js";

const abrir = (hoja) => poner({ hoja });

/* ============ Hoy ============ */
function Heroe({ st }) {
  const semana = semanaActual(st);
  const dia = diaQueToca(st);
  const a = avance(dia.ejercicios);
  const prox = proximaSerie(dia);
  const foco = prox?.ej.implemento === "barra" ? prox : null;
  const ej = foco?.ej ?? dia.ejercicios.find((e) => e.implemento === "barra");
  const serie = foco?.serie ?? ej.sets[0];
  const max = ej.lev ? basicos(st).find((b) => b.lev === ej.lev).mejor : null;
  const kg = serie.real_peso ?? serie.target_peso;
  const ir = () => irA(prox ? `ejercicio-${prox.ej.id}` : `resumen-${dia.id}`);
  return html`<section className="tarima heroe" style=${{ "--color": ej.lev ? `var(--lev-${ej.lev})` : "var(--accion)" }}>
    <div className="heroe__txt">
      <p>Semana ${semana.semana}, día ${dia.dia}</p>
      <h2>${dia.titulo}</h2></div>
    <div className="heroe__kg"><${Kilos} kg=${kg} intensidad=${max ? kg / max : 0.7} />
      <p><b>${ej.nombre}</b><span>${serie.target_reps} reps a RPE ${num(serie.target_rpe)}${max ? `, ${Math.round((kg / max) * 100)} % de tu mejor e1RM` : ""}</span></p></div>
    <div className="heroe__barra"><div className="solo-chico"><${Barra} kg=${kg} alto=${170} vt="barra" /></div><div className="solo-grande"><${Barra} kg=${kg} alto=${190} modo="completa" /></div></div>
    <div className="heroe__pie">
      <span className="heroe__av"><i style=${{ "--p": a.pct }}></i></span>
      <span>${a.completo ? `${a.total} series hechas en ${minutos(dia)} min` : a.hechas ? `${a.hechas} de ${a.total} series` : `${dia.ejercicios.length} ejercicios, ${a.total} series`}</span>
      <button type="button" className="boton boton--luz" onClick=${ir}>${a.completo ? "Ver el resumen" : a.hechas ? "Seguir entrenando" : "Empezar"}</button></div></section>`;
}
function EstadoTrac({ st }) {
  const hoy = hoyLocal();
  const t = st.trac[hoy];
  const vals = t ? TRAC_ITEMS.map((i) => t[i.key]).filter((v) => v != null) : [];
  return html`<section className="bloque trac-hoy">
    <div className="titulo-sec"><h2>${t ? "Cómo llegaste hoy" : "¿Cómo llegaste hoy?"}</h2>
      ${t && vals.length ? html`<p><b>${num(vals.reduce((a, b) => a + b, 0) / vals.length, 1)}</b> de 5</p>` : null}</div>
    <div className="trac-cols">${TRAC_ITEMS.map((i) => {
      const v = t?.[i.key] ?? null;
      return html`<span key=${i.key} className=${v == null ? "nada" : v <= 2 ? "bajo" : ""}><i style=${{ "--v": v ?? 0 }}></i><em>${i.label}</em></span>`;
    })}</div>
    <button type="button" className=${`boton ${t ? "boton--sec" : ""} boton--ancho`} onClick=${() => abrir({ tipo: "trac", fecha: hoy })}>${t ? "Corregir Trac" : "Cargar Trac"}</button></section>`;
}
function Basico({ b }) {
  const pts = b.sesiones.map((s) => ({ fecha: s.fecha, y: s.mejor.kg }));
  if (b.mejor == null) return html`<div className="basico vacio"><span className="basico__n">${b.nombre}</span><p>Cargá una serie para ver tu e1RM.</p></div>`;
  const esPr = b.actual === b.mejor;
  return html`<button type="button" className="basico" style=${{ "--color": `var(--lev-${b.lev})` }} onClick=${() => abrir({ tipo: "levantamiento", lev: b.lev })}>
    <span className="basico__n"><i></i>${b.nombre}</span>
    <span className="basico__kg"><${Contador} v=${b.actual} dec=${1} sufijo="kg" /></span>
    <span className="basico__pr">${esPr ? `Tu mejor marca, ${hace(b.mejor_fecha)}` : `Mejor: ${num(b.mejor)} kg, ${hace(b.mejor_fecha)}`}</span>
    <${Linea} puntos=${pts.slice(-12)} color=${`var(--lev-${b.lev})`} alto=${58} chica etiqueta=${`Tendencia de e1RM de ${b.nombre}`} /></button>`;
}
function Volumen({ st }) {
  const v = volumenSemanal(st);
  const [sel, setSel] = useState(v.length - 1);
  const [tabla, setTabla] = useState(false);
  const max = Math.max(...v.map((x) => x.basicos + x.accesorios));
  const x = v[Math.min(sel, v.length - 1)];
  return html`<section className="bloque volumen">
    <div className="titulo-sec"><h2>Volumen semanal</h2><button type="button" className="chato" onClick=${() => setTabla(!tabla)}>${tabla ? "Ver gráfico" : "Ver tabla"}</button></div>
    ${tabla ? html`<div className="tabla-caja"><table className="tabla"><thead><tr><th>Semana (ISO)</th><th>Básicos</th><th>Accesorios</th><th>Total</th></tr></thead>
      <tbody>${[...v].reverse().map((w) => html`<tr key=${w.semana}><td>${w.semana}</td><td>${w.basicos}</td><td>${w.accesorios}</td><td>${w.basicos + w.accesorios}</td></tr>`)}</tbody></table></div>`
    : html`<${Fragment}>
      <p className="volumen__sel"><b>${x.basicos + x.accesorios} series</b> en la semana ${x.semana}</p>
      <div className="cols">${v.map((w, i) => html`<button type="button" key=${w.semana} className=${w === x ? "sel" : ""} aria-pressed=${w === x}
          aria-label=${`Semana ${w.semana}: ${w.basicos} series de básicos y ${w.accesorios} de accesorios`} onClick=${() => setSel(i)} onPointerEnter=${(e) => e.pointerType === "mouse" && setSel(i)}>
        <span className="cols__pila"><i className="acc" style=${{ height: `${(w.accesorios / max) * 100}%`, "--i": i }}></i><i className="bas" style=${{ height: `${(w.basicos / max) * 100}%`, "--i": i }}></i></span><em>${w.semana.slice(5)}</em></button>`)}</div>
      <p className="leyenda"><span><i className="bas"></i>Básicos <b>${x.basicos}</b></span><span><i className="acc"></i>Accesorios <b>${x.accesorios}</b></span></p><//>`}</section>`;
}
export function Hoy() {
  const st = useEstado();
  const hoy = hoyLocal();
  const bs = basicos(st);
  const total = bs.reduce((a, b) => a + (b.actual ?? 0), 0);
  const semana = semanaActual(st);
  const toca = diaQueToca(st);
  const ing = st.ingesta[hoy], obj = objetivoPara(st, hoy);
  const peso = tendenciaPeso(st);
  const u = peso[peso.length - 1];
  const ayer = sumarDias(hoy, -1);
  return html`<div className="pagina hoy">
    <header className="cab"><div><h1>Hoy</h1><p>${fechaLarga(hoy)}</p></div>
      <button type="button" className="redondo solo-chico" aria-label="Ajustes" onClick=${() => abrir({ tipo: "ajustes" })}><${Icono} n="ajustes" /></button></header>
    <${Heroe} st=${st} />
    <${EstadoTrac} st=${st} />
    <section className="bloque semana-hoy"><div className="titulo-sec"><h2>Semana ${semana.semana}</h2><button type="button" className="chato" onClick=${() => irA("programa")}>Ver programa</button></div>
      <div className="aros">${semana.dias.map((d) => {
        const a = avance(d.ejercicios);
        const lev = d.ejercicios.find((e) => e.lev)?.lev;
        return html`<button type="button" key=${d.id} className=${`${d.id === toca.id ? "toca" : ""} ${a.completo ? "completo" : ""}`} onClick=${() => irA(`dia-${d.id}`)} aria-label=${`Día ${d.dia}, ${d.titulo}, ${a.hechas} de ${a.total} series`}>
          <${Aro} pct=${a.pct} tam=${54} grosor=${6} color=${a.completo ? "var(--accion)" : `var(--lev-${lev})`}><b>${d.dia}</b><//>
          <em>${d.fecha ? diaSemana(d.fecha) + " " + Number(d.fecha.slice(8)) : d.id === toca.id ? "hoy" : "después"}</em></button>`;
      })}</div></section>
    <section className="basicos"><div className="titulo-sec"><h2>e1RM de los básicos</h2><p>Total <b>${num(Math.round(total * 10) / 10)} kg</b></p></div>
      <div className="basicos__fila">${bs.map((b) => html`<${Basico} key=${b.lev} b=${b} />`)}</div></section>
    <section className="diario" aria-label="Registro diario">
      <button type="button" onClick=${() => irA("nutricion")}><${Icono} n="nutricion" /><span>Ingesta de hoy</span><b>${ing ? num(ing.kcal) : "—"}<small>${obj ? `de ${num(obj.kcal)} kcal` : "kcal"}</small></b></button>
      <button type="button" onClick=${() => irA("cuerpo")}><${Icono} n="cuerpo" /><span>Peso, ${hace(u.fecha)}</span><b>${num(u.peso_kg)}<small>kg</small></b></button>
      <button type="button" onClick=${() => irA("nutricion")}><${Icono} n="pasos" /><span>Pasos de ayer</span><b>${st.pasos[ayer] ? num(st.pasos[ayer]) : "—"}</b></button></section>
    <${Volumen} st=${st} /></div>`;
}
export function HojaLevantamiento({ lev, onCerrar }) {
  const st = useEstado();
  const b = basicos(st).find((x) => x.lev === lev);
  const color = `var(--lev-${lev})`;
  const serie = (s) => `${num(s.real_peso)} × ${s.real_reps} @${num(s.real_rpe)}`;
  return html`<${Hoja} titulo=${b.nombre} onCerrar=${onCerrar}>
    <dl className="datos"><div><dt>Actual, últimas 3 sesiones</dt><dd>${num(b.actual)}<small>kg</small></dd></div><div><dt>Mejor histórico, ${hace(b.mejor_fecha)}</dt><dd>${num(b.mejor)}<small>kg</small></dd></div></dl>
    <${Linea} puntos=${b.sesiones.map((s) => ({ fecha: s.fecha, y: s.mejor.kg, s: s.mejor.serie }))} color=${color} alto=${230} etiqueta=${`e1RM por sesión de ${b.nombre}`}
      referencia=${{ y: b.mejor, texto: `Mejor, ${num(b.mejor)} kg` }}
      tooltip=${(p) => html`<b>${num(p.y)} kg</b><span>${serie(p.s)}</span><span>${fechaCorta(p.fecha)}</span>`} />
    <table className="tabla"><thead><tr><th>Fecha</th><th>Mejor serie</th><th>e1RM</th></tr></thead>
      <tbody>${[...b.sesiones].reverse().slice(0, 8).map((s) => html`<tr key=${s.dia_id}><td>${fechaCorta(s.fecha)}</td><td>${serie(s.mejor.serie)}</td><td><b>${num(s.mejor.kg)}</b></td></tr>`)}</tbody></table>
    <p className="ayuda">Solo cuentan las series a RPE 7 o más. El e1RM sale de la tabla RTS.</p><//>`;
}

/* ============ Nutrición ============ */
function Carga({ ing, obj }) {
  // Las kcal del día como discos que se cargan en la barra; el tope marca el objetivo.
  const kc = MACROS.map((m) => ({ ...m, v: ing ? ing[m.key] * m.kcal : 0 }));
  const suma = kc.reduce((a, m) => a + m.v, 0);
  const total = ing?.kcal ?? 0;
  const escala = Math.max(obj?.kcal ?? 0, total, 1) * 1.06;
  return html`<div className="carga-dia" role="img" aria-label=${`${num(total)} kcal${obj ? ` de ${num(obj.kcal)}` : ""}`}>
    <span className="carga-dia__eje"></span>
    <div className="carga-dia__discos">${kc.map((m, i) => html`<i key=${m.key} className=${`disco--${m.color}`} style=${{ "--w": suma ? ((m.v / suma) * total) / escala : 0, "--i": i }}></i>`)}</div>
    ${obj && html`<span className="carga-dia__meta" style=${{ left: `${(obj.kcal / escala) * 100}%` }}><em>${num(obj.kcal)}</em></span>`}</div>`;
}
export function Nutricion() {
  const st = useEstado();
  const hoy = hoyLocal();
  const [fecha, setFecha] = useState(hoy);
  const ing = st.ingesta[fecha], obj = objetivoPara(st, fecha), pasos = st.pasos[fecha];
  const tira = useRef(null);
  const dias = useMemo(() => Array.from({ length: 21 }, (_, i) => sumarDias(hoy, i - 20)), [hoy]);
  useEffect(() => { if (tira.current) tira.current.scrollLeft = tira.current.scrollWidth; }, []);
  const resta = obj && ing ? obj.kcal - ing.kcal : null;
  const ult7 = dias.slice(-8, -1).map((f) => st.ingesta[f]).filter(Boolean);
  const prom = ult7.length ? Math.round(ult7.reduce((a, x) => a + x.kcal, 0) / ult7.length) : null;
  return html`<div className="pagina">
    <header className="cab"><div><h1>Nutrición</h1><p>${fecha === hoy ? "Hoy" : fechaLarga(fecha)}</p></div>
      <label className="elegir elegir--fecha"><span className="oculto">Ir a otra fecha</span><${Icono} n="calendario" t=${18} />
        <input id="nutri-fecha" type="date" value=${fecha} max=${hoy} onChange=${(e) => e.target.value && setFecha(e.target.value)} /></label></header>
    <div className="tira-dias" ref=${tira}>${dias.map((f) => {
      const x = st.ingesta[f], o = objetivoPara(st, f);
      const p = x && o ? x.kcal / o.kcal : 0;
      return html`<button type="button" key=${f} className=${`${f === fecha ? "sel" : ""} ${x ? "" : "nada"} ${p > 1.05 ? "pasado" : ""}`} aria-pressed=${f === fecha}
        aria-label=${`${fechaLarga(f)}: ${x ? `${num(x.kcal)} kcal` : "sin cargar"}`} onClick=${() => setFecha(f)}>
        <span><i style=${{ "--p": Math.min(p, 1.15) / 1.15 }}></i></span><em>${diaSemana(f).charAt(0).toUpperCase()}</em><b>${Number(f.slice(8))}</b></button>`;
    })}</div>
    <div className="dos-cols">
      <section>
        <div className="kcal"><span className="cifra" style=${estiloCifra(obj && ing ? acotar(ing.kcal / obj.kcal, 0.3, 1) : 0.3)}>${ing ? html`<${Contador} v=${ing.kcal} />` : "—"}<small>kcal</small></span>
          <p>${!ing ? "Todavía no cargaste este día." : resta == null ? "Sin objetivo del coach para esta fecha." : resta > 0 ? `Te quedan ${num(resta)} para el objetivo.` : resta === 0 ? "Justo en el objetivo." : `Te pasaste por ${num(-resta)}.`}</p></div>
        <${Carga} key=${fecha} ing=${ing} obj=${obj} />
        <ul className="macros">${MACROS.map((m) => {
          const v = ing?.[m.key], o = obj?.[m.key];
          const pasa = v != null && o != null && v > o;
          return html`<li key=${m.key}><span className="macros__n"><i className=${`disco--${m.color}`}></i>${m.label}</span>
            <span className="macros__v"><b>${v == null ? "—" : html`<${Contador} v=${v} />`}</b>${o != null && ` de ${o} g`}${pasa && html`<em>+${v - o}</em>`}</span>
            ${o != null && html`<span className="macros__b" role="progressbar" aria-label=${m.label} aria-valuemin="0" aria-valuemax=${o} aria-valuenow=${v ?? 0}><i className=${`disco--${m.color}`} style=${{ "--p": Math.min(1, (v ?? 0) / o) }}></i></span>`}</li>`;
        })}</ul>
        ${ing?.comentario && html`<p className="cita">${ing.comentario}</p>`}
        <button type="button" className=${`boton boton--ancho ${ing ? "boton--sec" : ""}`} onClick=${() => abrir({ tipo: "ingesta", fecha })}>${ing ? "Corregir ingesta" : "Cargar ingesta"}</button>
      </section>
      <aside>
        ${obj && html`<div className="bloque"><h3>Objetivo del coach</h3>${obj.nota && html`<${Notas} texto=${obj.nota} />`}<p className="ayuda">Rige desde el ${fechaCorta(obj.desde)}, igual todos los días.</p></div>`}
        <dl className="datos">
          <div><dt>Pasos diarios</dt><dd>${pasos != null ? html`<${Contador} v=${pasos} />` : "—"}</dd>${pasos == null && html`<p>${fecha === hoy ? "Llegan solos del iPhone después de medianoche." : "No llegaron para esta fecha."}</p>`}</div>
          <div><dt>Promedio de los últimos 7 días</dt><dd>${prom ? num(prom) : "—"}<small>kcal</small></dd><p>${ult7.length} de 7 días cargados</p></div></dl>
      </aside></div></div>`;
}
export function HojaIngesta({ fecha, onCerrar }) {
  const st = useEstado();
  const ing = st.ingesta[fecha];
  const CAMPOS = [{ key: "kcal", label: "Kcal", u: "kcal" }, ...MACROS.map((m) => ({ key: m.key, label: m.label, u: "g" }))];
  const [f, setF] = useState(() => Object.fromEntries(CAMPOS.map((c) => [c.key, ing ? String(ing[c.key]) : ""])));
  const [com, setCom] = useState(ing?.comentario ?? "");
  const [err, setErr] = useState({});
  const n = (k) => aNumero(f[k]);
  const suma = MACROS.every((m) => Number.isInteger(n(m.key))) ? MACROS.reduce((a, m) => a + n(m.key) * m.kcal, 0) : null;
  const lejos = suma != null && Number.isInteger(n("kcal")) && Math.abs(suma - n("kcal")) > Math.max(60, n("kcal") * 0.05);
  const guardar = (cerrar) => {
    const e = {};
    for (const c of CAMPOS) if (!Number.isInteger(n(c.key)) || n(c.key) < 0) e[c.key] = "Cargá un entero, 0 o más";
    setErr(e);
    if (Object.keys(e).length) return;
    poner((s) => ({ ingesta: { ...s.ingesta, [fecha]: { ...Object.fromEntries(CAMPOS.map((c) => [c.key, n(c.key)])), comentario: com.trim() || null } } }));
    sincronizar();
    cerrar();
    avisar(ing ? "Ingesta corregida" : "Ingesta guardada");
  };
  return html`<${Hoja} titulo=${ing ? "Corregir ingesta" : "Cargar ingesta"} onCerrar=${onCerrar}
      pie=${(cerrar) => html`<button type="button" className="boton boton--ancho" onClick=${() => guardar(cerrar)}>${ing ? "Guardar corrección" : "Guardar ingesta"}</button>`}>
    <p className="ayuda">${fechaLarga(fecha)}. Copiá los totales del resumen diario de MyFitnessPal; los cuatro valores son obligatorios.</p>
    <div className="campos campos--2">${CAMPOS.map((c) => html`<label key=${c.key} className=${`campo campo--num ${err[c.key] ? "mal" : ""}`}><span>${c.label}</span>
      <span className="campo__caja"><input id=${`ing-${c.key}`} inputMode="numeric" autoComplete="off" value=${f[c.key]} onChange=${(e) => setF({ ...f, [c.key]: e.target.value })} aria-invalid=${!!err[c.key]} /><em>${c.u}</em></span>
      ${err[c.key] && html`<strong>${err[c.key]}</strong>`}</label>`)}</div>
    ${suma != null && html`<p className=${`chequeo ${lejos ? "lejos" : ""}`}>${lejos ? `Tus macros suman ${num(suma)} kcal, lejos de lo que pusiste. Fijate si hay un error de tipeo.` : `Los macros suman ${num(suma)} kcal. Cierra.`}</p>`}
    <label className="campo"><span>Comentario, opcional</span><textarea id="ing-com" rows="2" placeholder="Ej: la cena fue a ojo" value=${com} onChange=${(e) => setCom(e.target.value)}></textarea></label><//>`;
}

/* ============ Cuerpo ============ */
export function Cuerpo() {
  const st = useEstado();
  const t = tendenciaPeso(st);
  const [rango, setRango] = useState(90);
  const u = t[t.length - 1];
  const desde = sumarDias(hoyLocal(), -rango);
  const vis = t.filter((r) => r.fecha >= desde);
  const hace30 = t.filter((r) => r.fecha <= sumarDias(u.fecha, -30)).pop();
  const dif = hace30 ? Math.round((u.pm - hace30.pm) * 10) / 10 : null;
  return html`<div className="pagina">
    <header className="cab"><div><h1>Cuerpo</h1><p>Último registro ${hace(u.fecha)}</p></div>
      <button type="button" className="boton" onClick=${() => abrir({ tipo: "cuerpo", fecha: hoyLocal() })}>Registrar</button></header>
    <div className="dos-cols dos-cols--ancha">
      <section>
        <div className="kcal"><span className="cifra" style=${estiloCifra(0.75)}><${Contador} v=${u.peso_kg} dec=${1} /><small>kg</small></span>
          <p>Promedio de 7 registros: <b>${num(u.pm, 1)} kg</b>${dif != null && `, ${dif >= 0 ? "+" : "−"}${num(Math.abs(dif))} en 30 días`}.</p></div>
        <div className="segmento" role="group" aria-label="Período">${[[30, "30 días"], [60, "60 días"], [90, "90 días"]].map(([d, l]) => html`<button type="button" key=${d} aria-pressed=${rango === d} onClick=${() => setRango(d)}>${l}</button>`)}</div>
        <${Linea} key=${rango} puntos=${vis.map((r) => ({ fecha: r.fecha, y: r.pm, crudo: r.peso_kg }))} crudos color="var(--accion)" alto=${240} etiqueta="Tendencia de peso"
          tooltip=${(p) => html`<b>${num(p.crudo)} kg</b><span>promedio ${num(p.y, 1)}</span><span>${fechaCorta(p.fecha)}</span>`} />
        <p className="leyenda"><span><i className="trazo"></i>Promedio de 7 registros</span><span><i className="punto"></i>Peso del día</span></p>
      </section>
      <aside className="perimetros"><h2>Perímetros</h2>
        ${PERIMETROS.map(({ key, label, protocolo }) => {
          const con = st.cuerpo.filter((r) => r[key] != null);
          const x = con[con.length - 1], p = con[con.length - 2];
          const d = x && p ? Math.round((x[key] - p[key]) * 10) / 10 : null;
          return html`<div key=${key} className="perimetro"><p><span>${label}</span><b>${x ? num(x[key]) : "—"}<small>cm</small></b>
              <em>${x ? `${hace(x.fecha)}${d ? `, ${d > 0 ? "+" : "−"}${num(Math.abs(d))}` : ""}` : "sin cargar"}</em></p>
            ${x && html`<${Cinta} valor=${x[key]} previo=${p?.[key]} />`}<small className="ayuda">${protocolo}</small></div>`;
        })}
      </aside></div>
    <section className="bloque historial"><h2>Registros</h2><ul>${[...t].reverse().slice(0, 8).map((r) => html`<li key=${r.fecha}><button type="button" onClick=${() => abrir({ tipo: "cuerpo", fecha: r.fecha })}>
      <span>${diaSemana(r.fecha)} ${fechaCorta(r.fecha)}</span><b>${num(r.peso_kg)} kg</b><em>${PERIMETROS.filter((p) => r[p.key] != null).map((p) => `${p.label.toLowerCase()} ${num(r[p.key])}`).join(", ")}</em><${Icono} n="lapiz" t=${16} /></button></li>`)}</ul></section></div>`;
}
export function HojaCuerpo({ fecha: inicial, onCerrar }) {
  const st = useEstado();
  const [fecha, setFecha] = useState(inicial);
  const reg = st.cuerpo.find((r) => r.fecha === fecha);
  const ultimo = st.cuerpo[st.cuerpo.length - 1];
  const aForm = (r) => ({ peso: r?.peso_kg ?? null, notas: r?.notas ?? "", ...Object.fromEntries(PERIMETROS.map((p) => [p.key, r?.[p.key] ?? null])) });
  const [f, setF] = useState(() => aForm(reg));
  const [err, setErr] = useState("");
  const cambiar = (nf) => { setFecha(nf); setF(aForm(st.cuerpo.find((r) => r.fecha === nf))); setErr(""); };
  const guardar = (cerrar) => {
    if (!(f.peso > 0)) return setErr("Cargá el peso: es lo único obligatorio.");
    const nuevo = { fecha, peso_kg: f.peso, notas: f.notas.trim() || null, ...Object.fromEntries(PERIMETROS.map((p) => [p.key, f[p.key] || null])) };
    poner((s) => ({ cuerpo: [...s.cuerpo.filter((r) => r.fecha !== fecha), nuevo].sort((a, b) => a.fecha.localeCompare(b.fecha)) }));
    sincronizar();
    cerrar();
    avisar(reg ? "Registro corregido" : "Registro guardado");
  };
  return html`<${Hoja} titulo=${reg ? "Corregir registro" : "Registro corporal"} onCerrar=${onCerrar}
      pie=${(cerrar) => html`${err && html`<p className="error" role="alert">${err}</p>`}<button type="button" className="boton boton--ancho" onClick=${() => guardar(cerrar)}>${reg ? "Guardar corrección" : "Guardar registro"}</button>`}>
    <label className="campo"><span>Fecha</span><input id="cuerpo-fecha" type="date" value=${fecha} max=${hoyLocal()} onChange=${(e) => e.target.value && cambiar(e.target.value)} /></label>
    <${Paso} grande=${0.7} etiqueta="Peso, kg" valor=${f.peso} vacio=${num(ultimo.peso_kg)} paso=${0.1} min=${30} max=${250}
      onCambio=${(v) => { setErr(""); setF((x) => ({ ...x, peso: x.peso == null && v === 30 ? ultimo.peso_kg : v })); }} />
    <${Dial} valor=${f.peso ?? ultimo.peso_kg} paso=${0.1} min=${30} max=${250} cada=${5} onCambio=${(v) => { setErr(""); setF((x) => ({ ...x, peso: v })); }} etiqueta="Peso, arrastrá para ajustar" />
    <h3>Perímetros, opcionales</h3>
    <div className="lista-paso">${PERIMETROS.map((p) => {
      const ref = st.cuerpo.filter((r) => r[p.key] != null).pop()?.[p.key] ?? 40;
      return html`<div key=${p.key}><${Paso} etiqueta=${`${p.label}, cm`} valor=${f[p.key]} paso=${0.1} min=${10} max=${200}
        onCambio=${(v) => setF((x) => ({ ...x, [p.key]: x[p.key] == null && v === 10 ? ref : v }))} /><small className="ayuda">${p.protocolo}</small></div>`;
    })}</div>
    <label className="campo"><span>Notas, opcional</span><textarea id="cuerpo-notas" rows="2" value=${f.notas} onChange=${(e) => setF({ ...f, notas: e.target.value })}></textarea></label><//>`;
}

/* ============ Trac ============ */
export function HojaTrac({ fecha: inicial, onCerrar }) {
  const st = useEstado();
  const [fecha, setFecha] = useState(inicial);
  const vacio = Object.fromEntries(TRAC_ITEMS.map((i) => [i.key, null]));
  const [f, setF] = useState(() => ({ ...vacio, ...st.trac[inicial] }));
  const cambiar = (nf) => { setFecha(nf); setF({ ...vacio, ...st.trac[nf] }); };
  const cargados = Object.values(f).filter((v) => v != null).length;
  const guardar = (cerrar) => {
    poner((s) => ({ trac: { ...s.trac, [fecha]: f } }));
    sincronizar();
    cerrar();
    avisar("Trac guardado");
  };
  return html`<${Hoja} titulo="Trac" onCerrar=${onCerrar} pie=${(cerrar) => html`<button type="button" className="boton boton--ancho" onClick=${() => guardar(cerrar)}>Guardar Trac<span className="boton__n">${cargados} de 7</span></button>`}>
    <label className="campo"><span>Fecha</span><input id="trac-fecha" type="date" value=${fecha} max=${hoyLocal()} onChange=${(e) => e.target.value && cambiar(e.target.value)} /></label>
    <p className="ayuda">Más alto es mejor. Tocá de nuevo el mismo valor para dejarlo sin registrar.</p>
    ${TRAC.map((g) => html`<fieldset key=${g.grupo} className="trac-g"><legend>${g.grupo}</legend>
      ${g.items.map((i) => {
        const v = f[i.key];
        return html`<div key=${i.key} className="trac-i" role="radiogroup" aria-label=${i.largo}><p><b>${i.largo}</b><span>${v ? i.op[v - 1] : "Sin registrar"}</span></p>
          <div className=${`escala ${v && v <= 2 ? "bajo" : ""}`}>${[1, 2, 3, 4, 5].map((n) => html`<button type="button" key=${n} role="radio" aria-checked=${v === n} aria-label=${i.op[n - 1]} className=${v && n <= v ? "on" : ""}
            onClick=${() => { vibrar(6); setF({ ...f, [i.key]: v === n ? null : n }); }}><i style=${{ "--n": n }}></i><em>${n}</em></button>`)}</div></div>`;
      })}</fieldset>`)}<//>`;
}

/* ============ Ajustes ============ */
export function HojaAjustes({ onCerrar }) {
  const st = useEstado();
  const temas = [["auto", "Automático"], ["claro", "Claro"], ["oscuro", "Oscuro"]];
  return html`<${Hoja} titulo="Ajustes" onCerrar=${onCerrar}>${(cerrar) => html`
    <h3>Tema</h3>
    <div className="segmento segmento--ancho" role="group" aria-label="Tema">${temas.map(([k, l]) => html`<button type="button" key=${k} aria-pressed=${st.tema === k} onClick=${() => poner({ tema: k })}>${l}</button>`)}</div>
    <button type="button" className="boton boton--sec boton--ancho" onClick=${() => { cerrar(); setTimeout(() => irA("acceso", "atras"), 240); }}><${Icono} n="salir" t=${18} />Cerrar sesión</button>
    <div className="solo-proto"><h3>Solo en este prototipo</h3><p className="ayuda">Los datos son de ejemplo. Estos botones muestran estados que en la app aparecen solos.</p>
      <button type="button" onClick=${() => { cerrar(); setTimeout(completarDia, 240); }}>Completar el día y ver el resumen</button>
      <button type="button" onClick=${() => { poner({ conexion: !st.conexion }); cerrar(); }}>${st.conexion ? "Cortar la conexión" : "Volver a conectar"}</button>
      <button type="button" onClick=${() => { poner({ versionNueva: true }); cerrar(); }}>Mostrar el aviso de versión nueva</button>
      <button type="button" onClick=${() => { cerrar(); setTimeout(reiniciar, 240); }}>Volver a los datos iniciales</button></div>`}<//>`;
}

/* ============ Acceso: cada letra carga un disco ============ */
const CARGA = [25, 25, 20, 15, 10, 5, 2.5, 1.25];
export function Acceso() {
  const [p, setP] = useState("");
  const [va, setVa] = useState(false);
  const entrar = (e) => {
    e.preventDefault();
    if (!p) return;
    setVa(true);
    setTimeout(() => irA("hoy"), 620);
  };
  return html`<div className=${`tarima acceso ${va ? "va" : ""}`}>
    <div className="acceso__barra"><${Barra} lista=${CARGA.slice(0, p.length)} modo="completa" alto=${190} /></div>
    <form onSubmit=${entrar}><h1>Mi Coach</h1>
      <label className="campo"><span>Contraseña</span><input id="acceso-clave" type="password" autoComplete="off" value=${p} onChange=${(e) => setP(e.target.value)} /></label>
      <button type="submit" className="boton boton--luz boton--ancho" disabled=${!p}>Entrar</button>
      <p className="ayuda">Es un prototipo: escribí cualquier cosa, no tu contraseña real.</p></form></div>`;
}
