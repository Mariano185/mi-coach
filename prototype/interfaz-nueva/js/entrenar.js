// Programa → Día → Ejercicio → Resumen.
import {
  html, Fragment, useState, useEffect, useRef, useMemo,
  num, fechaCorta, diaSemana, hace, hoyLocal, acotar, vibrar, horaAhora, difDias, fechaLarga,
} from "./nucleo.js";
import { calcularE1rm, motivoSinE1rm, pctRts } from "./datos.js";
import {
  useEstado, poner, irA, avisar, avance, buscarDia, buscarEjercicio, semanaActual, diaQueToca, proximaSerie, hecha, cargada,
  sesionesDe, basicos, volumenMusculo, tonelaje, cambiarDia, guardarSerie, nombreVisible, sincronizar, leer, todosLosDias,
} from "./estado.js";
import {
  Icono, Implemento, MiniDiscos, textoDiscos, Kilos, Contador, Dial, Paso, Luces, Aro, Notas, Plegable, soplarTiza,
} from "./piezas.js";

const SECCION = { main: "Básicos", accesorio: "Accesorios", core: "Core y opcionales" };
const colorDe = (dia) => {
  const lev = dia.ejercicios.find((e) => e.lev)?.lev;
  return lev ? `var(--lev-${lev})` : "var(--accion)";
};
export function minutos(dia) {
  if (!dia.hora_inicio || !dia.hora_fin) return null;
  const m = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const d = m(dia.hora_fin) - m(dia.hora_inicio);
  return d < 0 ? d + 1440 : d;
}

/* ============ Programa ============ */
function FilaDia({ dia, toca }) {
  const a = avance(dia.ejercicios);
  const min = minutos(dia);
  return html`<li><button type="button" className=${`fila-dia ${toca ? "toca" : ""} ${a.completo ? "completo" : ""}`} onClick=${() => irA(`dia-${dia.id}`)}>
    <${Aro} pct=${a.pct} tam=${58} grosor=${6} color=${a.completo ? "var(--accion)" : colorDe(dia)}><b>${dia.dia}</b><//>
    <span className="fila-dia__txt">
      <span className="fila-dia__tit" style=${{ viewTransitionName: `dia-${dia.id}` }}>${dia.titulo}</span>
      <span className="fila-dia__ej">${dia.ejercicios.map((e) => e.nombre).join(", ")}</span>
      <span className="fila-dia__meta">
        <span className="tipo">${nombreVisible(dia.tipo)}</span>
        ${dia.fecha ? html`<span>${diaSemana(dia.fecha)} ${fechaCorta(dia.fecha)}</span>` : html`<span>${toca ? "Te toca hoy" : "Sin fecha"}</span>`}
        <span>${a.hechas ? `${a.hechas} de ${a.total} series` : `${a.total} series`}</span>
        ${a.hechas > 0 && min ? html`<span>${min} min</span>` : null}
      </span></span>
    <${Icono} n="adelante" t=${18} /></button></li>`;
}

export function Programa({ id }) {
  const st = useEstado();
  const actual = semanaActual(st);
  const semana = st.semanas.find((w) => w.id === id) ?? actual;
  const meso = st.mesos.find((m) => m.id === semana.meso_id);
  const semanas = st.semanas.filter((w) => w.meso_id === meso.id);
  const max = Math.max(...semanas.map((w) => avance(w.dias.flatMap((d) => d.ejercicios)).total));
  const toca = diaQueToca(st);
  const musculos = volumenMusculo(semana);
  const maxMus = Math.max(...musculos.map((m) => m.prog));
  const a = avance(semana.dias.flatMap((d) => d.ejercicios));
  const cambiarMeso = (mid) => {
    const ws = st.semanas.filter((w) => w.meso_id === Number(mid));
    irA(`semana-${ws[ws.length - 1].id}`);
  };
  return html`<div className="pagina">
    <header className="cab"><div><h1>Programa</h1></div>
      <label className="elegir"><span className="oculto">Mesociclo</span>
        <select id="meso" value=${meso.id} onChange=${(e) => cambiarMeso(e.target.value)}>
          ${st.mesos.map((m) => html`<option key=${m.id} value=${m.id}>${m.nombre}</option>`)}</select><${Icono} n="abajo" t=${16} /></label></header>

    <section className="semanas" aria-label="Semanas del mesociclo">
      ${semanas.map((w) => {
        const v = avance(w.dias.flatMap((d) => d.ejercicios));
        return html`<button type="button" key=${w.id} className=${w.id === semana.id ? "sel" : ""} aria-pressed=${w.id === semana.id}
            aria-label=${`Semana ${w.semana}, ${v.hechas} de ${v.total} series`} onClick=${() => irA(`semana-${w.id}`, w.id > semana.id ? "adelante" : "atras")}>
          <span className="semanas__col" style=${{ "--h": v.total / max }}><i style=${{ "--p": v.pct }}></i></span>
          <b>${w.semana}</b></button>`;
      })}
      ${meso.id === actual.meso_id && html`<p className="semanas__sig">El coach arma la ${actual.semana + 1} cuando cierres esta.</p>`}
    </section>

    <div className="programa">
      <section>
        <div className="titulo-sec"><h2>Semana ${semana.semana}</h2><p>${semana.nombre}, ${semana.bloque.toLowerCase()}. ${a.hechas} de ${a.total} series.</p></div>
        <ol className="dias">${semana.dias.map((d) => html`<${FilaDia} key=${d.id} dia=${d} toca=${semana.id === actual.id && d.id === toca.id && !avance(d.ejercicios).completo} />`)}</ol>
      </section>
      <aside>
        ${semana.notas && html`<div className="bloque"><h3>Notas del coach</h3><${Notas} texto=${semana.notas} /></div>`}
        <div className="bloque"><h3>Series por músculo</h3>
          <ul className="musculos">${musculos.map((m) => html`<li key=${m.musculo}>
            <span>${m.musculo}</span>
            <span className="musculos__barra" style=${{ "--prog": m.prog / maxMus, "--comp": m.prog ? m.comp / m.prog : 0 }}><i></i></span>
            <span className="musculos__n"><b>${num(m.comp, 1)}</b> de ${num(m.prog, 1)}</span></li>`)}</ul>
          <p className="ayuda">Las series donde el músculo ayuda cuentan la mitad.</p></div>
      </aside></div></div>`;
}

/* ============ Día ============ */
export function Dia({ id }) {
  const st = useEstado();
  const r = buscarDia(st, id);
  const [notas, setNotas] = useState(r?.dia.notas_atleta ?? "");
  if (!r) return html`<${NoEsta} />`;
  const { dia, semana } = r;
  const a = avance(dia.ejercicios);
  const prox = proximaSerie(dia);
  const grupos = ["main", "accesorio", "core"].map((s) => [s, dia.ejercicios.filter((e) => e.seccion === s)]).filter(([, x]) => x.length);
  const conTrac = st.trac[dia.fecha ?? hoyLocal()];
  const campo = (k, tipo, et) => html`<label className="campo"><span>${et}</span>
    <input id=${`dia-${k}`} type=${tipo} value=${dia[k] ?? ""} onChange=${(e) => cambiarDia(dia.id, { [k]: e.target.value || null })} /></label>`;
  return html`<div className="pagina pagina--dia" style=${{ "--color": colorDe(dia) }}>
    <header className="cab cab--sub">
      <button type="button" className="redondo" aria-label="Volver a la semana" onClick=${() => irA(`semana-${semana.id}`, "atras")}><${Icono} n="atras" /></button>
      <p>Semana ${semana.semana}, día ${dia.dia}</p><${Sync} /></header>
    <div className="dia-tit"><h1 style=${{ viewTransitionName: `dia-${dia.id}` }}>${dia.titulo}</h1>
      <p><span className="tipo">${nombreVisible(dia.tipo)}</span> ${a.hechas} de ${a.total} series${a.hechas ? html`, ${num(tonelaje(dia.ejercicios))} kg movidos` : ""}</p></div>

    <div className="dia">
      <section className="dia__lista">
        ${grupos.map(([sec, ejs]) => html`<div key=${sec}><h2 className="sub">${SECCION[sec]}</h2>
          <ul className="ejercicios">${ejs.map((e) => {
            const av = avance([e]);
            return html`<li key=${e.id}><button type="button" className=${`fila-ej ${av.completo ? "completo" : ""}`} onClick=${() => irA(`ejercicio-${e.id}`)}>
              <span className="fila-ej__txt"><span className="fila-ej__n" style=${{ viewTransitionName: `ej-${e.id}` }}>${e.nombre}</span>
                <span className="fila-ej__p">${e.reps_text}, ${e.carga_text}, RPE ${e.rpe_text}</span></span>
              <${Luces} sets=${e.sets} hecha=${hecha} /></button></li>`;
          })}</ul></div>`)}
      </section>
      <aside>
        ${prox ? html`<button type="button" className="boton boton--ancho boton--pega" onClick=${() => irA(`ejercicio-${prox.ej.id}`)}>
            ${a.hechas ? `Seguir con ${prox.ej.nombre}` : "Empezar el día"}</button>`
          : html`<button type="button" className="boton boton--ancho boton--pega" onClick=${() => irA(`resumen-${dia.id}`)}>Ver el resumen</button>`}
        ${dia.notas && html`<div className="bloque"><h3>Notas del coach</h3><${Notas} texto=${dia.notas} /></div>`}
        ${dia.warmup && html`<${Plegable} titulo="Entrada en calor"><${Notas} texto=${dia.warmup} /><//>`}
        <div className="bloque"><h3>Sesión</h3>
          <div className="campos campos--3">${campo("fecha", "date", "Fecha")}${campo("hora_inicio", "time", "Inicio")}${campo("hora_fin", "time", "Fin")}</div>
          <p className="ayuda">Se completan solas con la primera y la última serie.</p>
          <button type="button" className="boton boton--sec boton--ancho" onClick=${() => poner({ hoja: { tipo: "trac", fecha: dia.fecha ?? hoyLocal() } })}>
            ${conTrac ? "Corregir el Trac de este día" : "Cargar el Trac de este día"}</button></div>
        <label className="bloque campo"><h3>Tus notas</h3>
          <textarea id="notas-dia" rows="3" placeholder="Cómo te sentiste, qué dolió, qué salteaste" value=${notas}
            onChange=${(e) => setNotas(e.target.value)} onBlur=${() => (notas || null) !== dia.notas_atleta && cambiarDia(dia.id, { notas_atleta: notas || null })}></textarea></label>
      </aside></div></div>`;
}
const NoEsta = () => html`<div className="pagina"><h1>No está</h1><p>Ese día o ejercicio no existe.</p>
  <button type="button" className="boton" onClick=${() => irA("hoy", "atras")}>Volver a Hoy</button></div>`;

export function Sync() {
  const { sync } = useEstado();
  if (sync === "error") return html`<button type="button" className="sync sync--error" onClick=${sincronizar}><${Icono} n="nubeNo" t=${18} />Reintentar</button>`;
  return html`<span className=${`sync sync--${sync}`} role="status"><${Icono} n="nube" t=${18} />${sync === "ok" ? "Guardado" : "Guardando"}</span>`;
}

/* ============ Ejercicio, serie por serie ============ */
function E1rm({ s }) {
  const c = calcularE1rm(s);
  if (!c) return html`<span className="e1rm e1rm--no">${motivoSinE1rm(s) ?? "—"}</span>`;
  return html`<span className=${`e1rm ${c.alta ? "" : "e1rm--baja"}`} title=${c.alta ? undefined : "Confianza baja (RPE menor a 7): no cuenta para el mejor e1RM"}>
    ${num(c.kg)}${!c.alta && html`<em>baja</em>`}</span>`;
}
function rampa(tope) {
  return [[20, 8], [0.45, 5], [0.62, 3], [0.77, 2], [0.9, 1]].map(([p, reps]) => ({ kg: p === 20 ? 20 : Math.max(20, Math.round((tope * p) / 5) * 5), reps }));
}

export function Ejercicio({ id }) {
  const st = useEstado();
  const r = buscarEjercicio(st, id);
  if (!r) return html`<${NoEsta} />`;
  return html`<${EjercicioDentro} key=${id} st=${st} ...${r} />`;
}
function EjercicioDentro({ st, semana, dia, ej, i }) {
  const primera = ej.sets.find((s) => !hecha(s));
  const [selId, setSel] = useState((primera ?? ej.sets[0]).id);
  const serie = ej.sets.find((s) => s.id === selId);
  // El peso arranca en el objetivo, o en el que realmente usaste si la serie anterior pedía lo mismo.
  const pesoInicial = (s, sets) => {
    if (s.real_peso != null) return s.real_peso;
    const ant = sets[s.n - 2];
    return ant && hecha(ant) && ant.target_peso === s.target_peso ? ant.real_peso : s.target_peso ?? (ej.implemento === "corporal" ? 0 : null);
  };
  const valores = (id) => {
    const { sets } = buscarEjercicio(leer(), ej.id).ej; // directo del store: puede haberse guardado algo recién
    const s = sets.find((x) => x.id === id);
    return { peso: pesoInicial(s, sets), reps: s.real_reps, rpe: s.real_rpe };
  };
  const [b, setB] = useState(() => valores(serie.id));
  const [cartel, setCartel] = useState(null);
  const [asentar, setAsentar] = useState(null); // lo último guardado, a la espera de que dejes de tocar
  const [foco, setFoco] = useState(false);
  const tarima = useRef(null);
  const quieto = useRef(0);
  const vistas = useRef(new Set(ej.sets.filter(cargada).map((s) => s.id))); // series cuyo récord ya se festejó

  // Todo se guarda solo, sin botón: medio segundo después del último cambio, o al irte de la serie o de la app.
  const pendiente = useRef(null);
  const actual = useRef(b);
  const guardar = () => {
    const p = pendiente.current;
    if (!p) return;
    clearTimeout(p.t);
    pendiente.current = null;
    const parche = Object.fromEntries(Object.entries(p.cambios).map(([k, v]) => [`real_${k}`, v]));
    if (!Object.keys(parche).length) return;
    if (actual.current.reps != null) parche.real_peso = actual.current.peso; // con reps, vale el peso que está a la vista
    const res = guardarSerie(ej.id, p.id, parche);
    if (res.recienHecha) soplarTiza(tarima.current?.querySelector(".implemento"), 34);
    setAsentar((a) => ({ ...res, id: p.id, pasar: res.recienCargada || (a?.id === p.id && a.pasar) }));
  };
  const anotar = (k, v, ms) => {
    clearTimeout(pendiente.current?.t);
    const cambios = { ...pendiente.current?.cambios };
    if (v === undefined) delete cambios[k]; else cambios[k] = v;
    actual.current = { ...actual.current, [k]: v === undefined ? b[k] : v };
    pendiente.current = { id: serie.id, cambios, t: ms ? setTimeout(guardar, ms) : 0 };
  };
  const cambiar = (k) => (v) => {
    if (performance.now() < quieto.current) return; // recién cambió la serie: ese toque era para la anterior
    anotar(k, v, 450);
    setB((x) => ({ ...x, [k]: v }));
  };
  const escribir = (k) => (v) => anotar(k, v, 0);
  useEffect(() => {
    const f = () => { if (document.hidden && pendiente.current) { guardar(); setB(actual.current); } };
    document.addEventListener("visibilitychange", f);
    return () => { document.removeEventListener("visibilitychange", f); guardar(); };
  }, []);
  const mostrar = (id) => { setSel(id); setAsentar(null); actual.current = valores(id); setB(actual.current); };
  const elegir = (s) => { if (s.id !== serie.id) { guardar(); mostrar(s.id); } };

  // Cuando soltás los campos: primero el récord, si hubo, y después la serie que sigue.
  useEffect(() => {
    if (!asentar || cartel || foco) return;
    const t = setTimeout(() => {
      if (asentar.supera && !vistas.current.has(asentar.id)) {
        vistas.current.add(asentar.id);
        vibrar([40, 50, 40, 50, 120]);
        soplarTiza(tarima.current?.querySelector(".implemento"), 130);
        return setCartel({ kg: asentar.e1rm.kg, antes: asentar.antes });
      }
      setAsentar(null);
      if (!asentar.pasar) return;
      if (avance(dia.ejercicios).completo) return irA(`resumen-${dia.id}`);
      const prox = ej.sets.find((s) => !hecha(s));
      if (!prox) return;
      quieto.current = performance.now() + 450;
      mostrar(prox.id);
    }, 1800);
    return () => clearTimeout(t);
  }, [asentar, cartel, foco, b]);

  const sesiones = useMemo(() => sesionesDe(st, ej.nombre).filter((s) => s.dia_id !== dia.id && s.fecha <= (dia.fecha ?? hoyLocal())), [st.semanas]);
  const ultima = sesiones[sesiones.length - 1];
  const max = ej.lev ? basicos(st).find((x) => x.lev === ej.lev).mejor : null;
  const intensidad = max ? (b.peso ?? 0) / max : 0.35 + 0.5 * acotar((b.peso ?? 0) / Math.max(1, (ej.sets[0].target_peso || 20) * 1.15), 0, 1);
  const paso = ej.implemento === "barra" ? 2.5 : ej.implemento === "mancuerna" ? 1 : 1.25;
  const tope = Math.max(60, Math.ceil(((ej.sets[0].target_peso ?? 20) * 1.8) / 10) * 10);
  const completo = ej.sets.every(hecha);
  const sig = dia.ejercicios[i + 1];
  const stats = {
    mejor: Math.max(0, ...ej.sets.map((s) => { const c = calcularE1rm(s); return c?.alta ? c.kg : 0; })),
    ton: tonelaje([ej]),
  };
  const listo = hecha(serie);
  const e1 = calcularE1rm(serie);
  const estado = listo
    ? serie.real_rpe == null ? "Anotada. Con el RPE sale el e1RM." : e1 ? html`Anotada. e1RM <b>${num(e1.kg)} kg</b>` : "Anotada."
    : serie.real_reps != null ? "Falta el peso." : serie.real_rpe != null ? "Faltan las reps." : "Cargá las reps y el RPE que hiciste.";
  function borrar() {
    clearTimeout(pendiente.current?.t);
    pendiente.current = null;
    vistas.current.delete(serie.id);
    guardarSerie(ej.id, serie.id, { real_peso: null, real_reps: null, real_rpe: null });
    mostrar(serie.id);
    avisar(`Serie ${serie.n} borrada`);
  }
  useEffect(() => { if (!cartel) return; const t = setTimeout(() => setCartel(null), 5200); return () => clearTimeout(t); }, [cartel]);

  const sinPeso = ej.implemento === "corporal";
  return html`<div className="serie" style=${{ "--color": ej.lev ? `var(--lev-${ej.lev})` : "var(--luz)" }}>
    <section className="tarima serie__tarima" ref=${tarima} onFocus=${(e) => setFoco(e.target.tagName === "INPUT")} onBlur=${() => setFoco(false)}>
      <header className="cab cab--sub">
        <button type="button" className="redondo" aria-label="Volver al día" onClick=${() => irA(`dia-${dia.id}`, "atras")}><${Icono} n="atras" /></button>
        <p>Día ${dia.dia}, ejercicio ${i + 1} de ${dia.ejercicios.length}</p><${Sync} /></header>
      <div className="serie__tit">
        <h1 style=${{ viewTransitionName: `ej-${ej.id}` }}>${ej.nombre}</h1>
        <p>Serie ${serie.n} de ${ej.sets.length}. Objetivo: ${serie.target_peso ? `${num(serie.target_peso)} kg × ` : ""}${serie.target_reps} a RPE ${num(serie.target_rpe)}</p></div>

      <div className="implemento"><${Implemento} ej=${ej} kg=${b.peso ?? 0} alto=${136} entrada=${false} vt="barra" /></div>

      <div className="carga">
        <${Paso} grande=${intensidad} etiqueta=${sinPeso ? "Lastre, kg" : "Peso, kg"} valor=${b.peso} paso=${paso} max=${500} onCambio=${cambiar("peso")} onTexto=${escribir("peso")} />
        <${Dial} valor=${b.peso ?? 0} paso=${paso} min=${0} max=${Math.max(tope, b.peso ?? 0)} cada=${paso === 1 ? 5 : 4} onCambio=${cambiar("peso")} etiqueta="Peso, arrastrá para ajustar" />
        <p className="carga__discos">${ej.implemento === "barra" ? textoDiscos(b.peso ?? 0) : ej.implemento === "mancuerna" ? "Peso de cada mancuerna" : sinPeso ? "0 si vas solo con tu peso" : "Peso marcado en la máquina"}</p></div>

      <div className="serie__sel" role="group" aria-label="Elegir serie">${ej.sets.map((s) => html`<button type="button" className="foco" key=${s.id} aria-pressed=${s.id === selId}
        aria-label=${`Serie ${s.n}${hecha(s) ? ", hecha" : ""}`} onClick=${() => elegir(s)}><i className=${hecha(s) ? "on" : ""}>${s.n}</i></button>`)}</div>

      <div className="carga__dos" key=${serie.id}>
        <${Paso} etiqueta="Reps" valor=${b.reps} vacio=${String(serie.target_reps)} inicial=${serie.target_reps} min=${1} max=${50} onCambio=${(v) => cambiar("reps")(v == null ? null : Math.round(v))} onTexto=${escribir("reps")}
          onFuera=${() => avisar("Las reps van de 1 a 50", "error")}><span className="paso__pie">objetivo ${serie.target_reps}</span><//>
        <${Paso} etiqueta="RPE" valor=${b.rpe} vacio=${num(serie.target_rpe)} inicial=${serie.target_rpe} paso=${0.5} min=${1} max=${10} onCambio=${cambiar("rpe")} onTexto=${escribir("rpe")}
          onFuera=${() => avisar("El RPE va de 1 a 10", "error")}><span className="paso__pie">${b.rpe == null ? `objetivo ${num(serie.target_rpe)}` : b.rpe >= 10 ? "al fallo" : `te quedaban ${num(10 - b.rpe)}`}</span><//></div>
      <div className="serie__pie"><p role="status">${estado}</p>
        ${(listo || serie.real_reps != null || serie.real_rpe != null) && html`<button type="button" className="chato" onClick=${borrar}>Borrar serie</button>`}</div>
      ${completo && sig && html`<button type="button" className="sigue" onClick=${() => irA(`ejercicio-${sig.id}`)}><span>Sigue</span><b>${sig.nombre}</b><${Icono} n="adelante" t=${18} /></button>`}
      ${cartel && html`<button type="button" className="cartel" onClick=${() => setCartel(null)}>
        <span className="focos"><i></i><i></i><i></i></span><b>${num(cartel.kg)} kg</b><span>Nuevo mejor e1RM. El anterior era ${num(cartel.antes)}.</span></button>`}
    </section>

    <section className="serie__lado">
      <div className="bloque bloque--tabla"><h3>Series</h3>
        <table className="series"><thead><tr><th><span className="oculto">Hecha</span></th><th>Objetivo</th><th>Real</th><th>e1RM</th></tr></thead>
          <tbody>${ej.sets.map((s) => html`<tr key=${s.id} className=${`${s.id === selId ? "sel" : ""} ${hecha(s) ? "hecha" : ""}`} onClick=${() => elegir(s)}>
            <td><button type="button" className="foco" aria-label=${`Serie ${s.n}${hecha(s) ? ", hecha" : ""}`} aria-pressed=${s.id === selId}><i className=${hecha(s) ? "on" : ""}>${s.n}</i></button></td>
            <td>${s.target_peso ? `${num(s.target_peso)} × ` : ""}${s.target_reps} <span>@${num(s.target_rpe)}</span></td>
            <td>${hecha(s) ? html`<b>${s.real_peso ? `${num(s.real_peso)} × ` : ""}${s.real_reps}</b> <span>${s.real_rpe == null ? "" : `@${num(s.real_rpe)}`}</span>` : html`<span>${s.real_peso != null ? `${num(s.real_peso)} × …` : "Sin hacer"}</span>`}</td>
            <td><${E1rm} s=${s} /></td></tr>`)}</tbody></table></div>
      <dl className="datos">
        <div><dt>Mejor e1RM de hoy</dt><dd>${stats.mejor ? html`${num(stats.mejor)}<small>kg</small>` : "—"}</dd></div>
        <div><dt>Tonelaje</dt><dd><${Contador} v=${stats.ton} sufijo="kg" /></dd></div></dl>
      ${ultima && html`<div className="bloque"><h3>La última vez, ${hace(ultima.fecha)}</h3>
        <p className="ultima">${ultima.sets.map((s) => html`<span key=${s.id}><b>${s.real_peso ? `${num(s.real_peso)} × ` : ""}${s.real_reps}</b> @${num(s.real_rpe)}</span>`)}</p></div>`}
      ${ej.notas && html`<div className="bloque"><h3>Notas del coach</h3><${Notas} texto=${ej.notas} /></div>`}
      ${ej.lev && html`<${Plegable} titulo="Subidas hasta la serie tope" resumen=${`${num(ej.sets[0].target_peso)} kg`}>
        <ol className="rampa">${rampa(ej.sets[0].target_peso).map((x, k) => html`<li key=${k}><b>${num(x.kg)}<small>kg</small></b><span>× ${x.reps}</span><${MiniDiscos} kg=${x.kg} /></li>`)}</ol><//>`}
      <nav className="vecinos" aria-label="Otros ejercicios del día">
        ${dia.ejercicios.map((e, k) => html`<button type="button" key=${e.id} aria-current=${e.id === ej.id ? "true" : undefined} onClick=${() => irA(`ejercicio-${e.id}`, k > i ? "adelante" : "atras")}>
          <span>${e.nombre}</span><${Luces} sets=${e.sets} hecha=${hecha} /></button>`)}</nav>
    </section></div>`;
}

/* ============ Resumen del día ============ */
export function Resumen({ id }) {
  const st = useEstado();
  const r = buscarDia(st, id);
  const [notas, setNotas] = useState(r?.dia.notas_atleta ?? "");
  const ref = useRef(null);
  useEffect(() => { const t = setTimeout(() => soplarTiza(ref.current, 110), 900); return () => clearTimeout(t); }, []);
  if (!r) return html`<${NoEsta} />`;
  const { dia, semana } = r;
  const a = avance(dia.ejercicios);
  const ton = tonelaje(dia.ejercicios);
  const previo = [...todosLosDias(st)].reverse().find((d) => d.id < dia.id && d.dia === dia.dia && d.fecha);
  const dif = previo ? ton - tonelaje(previo.ejercicios) : null;
  const prs = basicos(st).filter((b) => b.mejor_fecha === dia.fecha && b.sesiones.length > 1);
  const min = minutos(dia);
  const guardarNotas = () => (notas || null) !== dia.notas_atleta && cambiarDia(dia.id, { notas_atleta: notas || null });
  return html`<div className="tarima resumen">
    <div className=${`focos focos--grandes ${a.completo ? "" : "focos--parcial"}`} ref=${ref} role="img" aria-label=${a.completo ? "Tres luces blancas" : "Día incompleto"}><i></i><i></i><i></i></div>
    <h1>${a.completo ? "Tres blancas" : "Día a medias"}</h1>
    <p className="resumen__sub">${a.completo ? `Cerraste ${dia.titulo.toLowerCase()}.` : `Hiciste ${a.hechas} de ${a.total} series de ${dia.titulo.toLowerCase()}.`}</p>
    <dl className="resumen__n">
      <div><dt>Movidos</dt><dd><${Contador} v=${ton} sufijo="kg" /></dd>${dif != null && html`<p>${dif >= 0 ? "+" : "−"}${num(Math.abs(dif))} contra la semana pasada</p>`}</div>
      <div><dt>Series</dt><dd>${a.hechas}<small>de ${a.total}</small></dd></div>
      <div><dt>Duración</dt><dd>${min == null ? "—" : html`<${Contador} v=${min} sufijo="min" />`}</dd></div></dl>
    ${prs.map((p) => html`<p key=${p.lev} className="resumen__pr" style=${{ "--color": `var(--lev-${p.lev})` }}><i></i><span>Nuevo mejor e1RM en ${p.nombre}</span><b>${num(p.mejor)} kg</b></p>`)}
    <label className="campo"><span>Contale al coach cómo fue</span>
      <textarea id="notas-resumen" rows="3" placeholder="Molestias, sensaciones, algo que cambiaste" value=${notas} onChange=${(e) => setNotas(e.target.value)} onBlur=${guardarNotas}></textarea></label>
    <button type="button" className="boton boton--luz boton--ancho" onClick=${() => irA("hoy", "atras")}>Volver a Hoy</button>
    <button type="button" className="chato" onClick=${() => irA(`dia-${dia.id}`, "atras")}>Revisar el día</button></div>`;
}
