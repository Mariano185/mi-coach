// Estado del prototipo: un store chico + acciones + lecturas derivadas.
import { useSyncExternalStore, hoyLocal, horaAhora, transicion } from "./nucleo.js";
import { crearDatos, calcularE1rm, LEVANTAMIENTOS } from "./datos.js";

let estado = null;
const subs = new Set();
export const leer = () => estado;
export function poner(parche) {
  estado = { ...estado, ...(typeof parche === "function" ? parche(estado) : parche) };
  subs.forEach((f) => f());
}
const suscribir = (f) => { subs.add(f); return () => subs.delete(f); };
export const useEstado = () => useSyncExternalStore(suscribir, leer);

export function iniciar(guardado) {
  estado = guardado?.v === 1 ? { ...guardado, hoja: null, aviso: null } : {
    v: 1, ...crearDatos(), sync: "ok", pendientes: [], conexion: true, versionNueva: false,
    hoja: null, aviso: null, vista: "escritorio", tema: "auto",
  };
  estado.ruta = leerRuta();
}

/* ---------- Rutas (hash) ---------- */
function leerRuta() {
  const h = location.hash.slice(1);
  const m = h.match(/^(semana|dia|ejercicio|resumen)-(\d+)$/);
  if (m) return { p: m[1], id: Number(m[2]) };
  return { p: ["programa", "nutricion", "cuerpo", "acceso"].includes(h) ? h : "hoy" };
}
let dir = "adelante";
export function irA(hash, sentido = "adelante") {
  if (location.hash.slice(1) === hash) return;
  dir = sentido;
  location.hash = hash;
}
export function escucharRutas(alCambiar) {
  const f = () => {
    const d = dir;
    dir = "atras"; // si el próximo cambio no pasa por irA, es el botón atrás del navegador
    transicion(() => { poner({ ruta: leerRuta(), hoja: null }); alCambiar(); }, d);
  };
  window.addEventListener("hashchange", f);
  return () => window.removeEventListener("hashchange", f);
}

/* ---------- Avisos ---------- */
let reloj;
export function avisar(texto, tipo = "ok", accion = null) {
  clearTimeout(reloj);
  poner({ aviso: { texto, tipo, accion, k: Date.now() } });
  reloj = setTimeout(() => poner({ aviso: null }), accion ? 6000 : 2800);
}

/* ---------- Lecturas ---------- */
export const hecha = (s) => s.real_peso != null && s.real_reps != null;
export const cargada = (s) => hecha(s) && s.real_rpe != null;
export const todosLosDias = (st) => st.semanas.flatMap((w) => w.dias);
export const semanaActual = (st) => st.semanas[st.semanas.length - 1];
export function avance(ejercicios) {
  let total = 0, hechas = 0;
  for (const e of ejercicios) for (const s of e.sets) { total++; if (hecha(s)) hechas++; }
  return { total, hechas, pct: total ? hechas / total : 0, completo: total > 0 && hechas === total };
}
export function buscarDia(st, id) {
  for (const semana of st.semanas) {
    const dia = semana.dias.find((d) => d.id === id);
    if (dia) return { semana, dia };
  }
  return null;
}
export function buscarEjercicio(st, id) {
  for (const semana of st.semanas) for (const dia of semana.dias) {
    const i = dia.ejercicios.findIndex((e) => e.id === id);
    if (i >= 0) return { semana, dia, ej: dia.ejercicios[i], i };
  }
  return null;
}
// El día que toca: el de hoy si ya arrancó, si no el primero sin completar de la semana en curso.
export function diaQueToca(st) {
  const semana = semanaActual(st);
  const deHoy = semana.dias.find((d) => d.fecha === hoyLocal());
  return deHoy ?? semana.dias.find((d) => avance(d.ejercicios).hechas === 0) ?? semana.dias[semana.dias.length - 1];
}
export function proximaSerie(dia) {
  for (const ej of dia.ejercicios) for (const s of ej.sets) if (!hecha(s)) return { ej, serie: s };
  return null;
}
export function nombreVisible(tipo) {
  return tipo === "A" || tipo === "B" ? `Opción ${tipo}` : tipo;
}
// Sesiones de un ejercicio en orden cronológico (GET /coach/progresion/:id).
export function sesionesDe(st, nombre) {
  const out = [];
  for (const dia of todosLosDias(st)) {
    if (!dia.fecha) continue;
    for (const e of dia.ejercicios) {
      if (e.nombre !== nombre) continue;
      const sets = e.sets.filter(hecha);
      if (!sets.length) continue;
      let mejor = null;
      for (const s of sets) {
        const c = calcularE1rm(s);
        if (c?.alta && (!mejor || c.kg > mejor.kg)) mejor = { kg: c.kg, serie: s };
      }
      out.push({ fecha: dia.fecha, dia_id: dia.id, sets, mejor });
    }
  }
  return out;
}
// GET /api/stats → basicos: mejor histórico + mejor de las últimas 3 sesiones.
export function basicos(st) {
  return Object.entries(LEVANTAMIENTOS).map(([lev, nombre]) => {
    const con = sesionesDe(st, nombre).filter((s) => s.mejor);
    let pr = null;
    for (const s of con) if (!pr || s.mejor.kg >= pr.mejor.kg) pr = s;
    const ult = con.slice(-3);
    return { lev, nombre, sesiones: con, mejor: pr?.mejor.kg ?? null, mejor_fecha: pr?.fecha ?? null, actual: ult.length ? Math.max(...ult.map((s) => s.mejor.kg)) : null };
  });
}
// Semana ISO como strftime('%Y-%W') de SQLite.
function semanaIso(f) {
  const [y, m, d] = f.split("-").map(Number);
  const f0 = new Date(Date.UTC(y, 0, 1));
  const yday = Math.round((Date.UTC(y, m - 1, d) - f0) / 86400000);
  const wday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return `${y}-${String(Math.floor((yday + 7 - wday) / 7)).padStart(2, "0")}`;
}
export function volumenSemanal(st) {
  const m = new Map();
  for (const d of todosLosDias(st)) {
    if (!d.fecha) continue;
    const k = semanaIso(d.fecha);
    const v = m.get(k) ?? { semana: k, basicos: 0, accesorios: 0 };
    for (const e of d.ejercicios) v[e.lev ? "basicos" : "accesorios"] += e.sets.filter(hecha).length;
    m.set(k, v);
  }
  return [...m.values()].filter((v) => v.basicos + v.accesorios > 0).sort((a, b) => a.semana.localeCompare(b.semana));
}
// v_volumen_por_musculo: series programadas y completadas de una semana de programa.
export function volumenMusculo(semana) {
  const m = new Map();
  for (const d of semana.dias) for (const e of d.ejercicios) for (const [mus, f] of e.musculos) {
    const v = m.get(mus) ?? { musculo: mus, prog: 0, comp: 0 };
    v.prog += e.sets.length * f;
    v.comp += e.sets.filter(hecha).length * f;
    m.set(mus, v);
  }
  return [...m.values()].sort((a, b) => b.prog - a.prog);
}
export function tonelaje(ejercicios) {
  let t = 0;
  for (const e of ejercicios) for (const s of e.sets) if (hecha(s)) t += s.real_peso * s.real_reps;
  return Math.round(t);
}
export const objetivoPara = (st, fecha) => [...st.objetivos].reverse().find((o) => o.desde <= fecha) ?? null;
export function tendenciaPeso(st) {
  return st.cuerpo.map((r, i, xs) => {
    const v = xs.slice(Math.max(0, i - 6), i + 1);
    return { ...r, pm: Math.round((v.reduce((a, x) => a + x.peso_kg, 0) / v.length) * 100) / 100 };
  });
}

/* ---------- Acciones ---------- */
export function cambiarDia(id, parche) {
  poner((st) => ({ semanas: st.semanas.map((w) => ({ ...w, dias: w.dias.map((d) => (d.id === id ? { ...d, ...parche } : d)) })) }));
  sincronizar();
}
let relojSync;
export function sincronizar() {
  clearTimeout(relojSync);
  poner({ sync: "guardando" });
  relojSync = setTimeout(() => {
    const ok = leer().conexion;
    poner({ sync: ok ? "ok" : "error" });
    if (!ok) avisar("No se pudo guardar: sin conexión con el server", "error", { texto: "Reintentar", fn: sincronizar });
  }, 750);
}
export function guardarSerie(ejId, serieId, reales) {
  const st = leer();
  const { dia, ej } = buscarEjercicio(st, ejId);
  const vieja = ej.sets.find((s) => s.id === serieId);
  const eraHecha = hecha(vieja);
  // El mejor sin contar esta serie: corregirla no la hace competir contra sí misma.
  const sinEsta = { ...st, semanas: st.semanas.map((w) => ({ ...w, dias: w.dias.map((d) => (d.id !== dia.id ? d : {
    ...d, ejercicios: d.ejercicios.map((e) => (e.id !== ejId ? e : { ...e, sets: e.sets.filter((s) => s.id !== serieId) })) })) })) };
  const antes = ej.lev ? basicos(sinEsta).find((b) => b.lev === ej.lev).mejor : null;
  const supera = (s) => { const c = calcularE1rm(s); return !!(ej.lev && c?.alta && antes != null && c.kg > antes); };
  const hoy = hoyLocal();
  const sets = ej.sets.map((s) => (s.id === serieId ? { ...s, ...reales } : s));
  const nueva = sets.find((s) => s.id === serieId);
  const ejercicios = dia.ejercicios.map((e) => (e.id === ejId ? { ...e, sets } : e));
  const parche = { ejercicios };
  const conValor = [nueva.real_peso, nueva.real_reps, nueva.real_rpe].some((v) => v != null);
  if (conValor) {
    parche.fecha = dia.fecha ?? hoy;
    parche.hora_inicio = dia.hora_inicio ?? horaAhora();
    if (!eraHecha && hecha(nueva) && parche.fecha === hoy) parche.hora_fin = horaAhora();
  }
  cambiarDia(dia.id, parche);
  return {
    e1rm: calcularE1rm(nueva), antes, supera: supera(nueva),
    recienHecha: !eraHecha && hecha(nueva), recienCargada: !cargada(vieja) && cargada(nueva),
  };
}
export function completarDia() {
  const dia = diaQueToca(leer());
  const ejercicios = dia.ejercicios.map((e) => ({
    ...e, sets: e.sets.map((s) => (hecha(s) ? s : { ...s, real_peso: s.target_peso, real_reps: s.target_reps, real_rpe: s.target_rpe })),
  }));
  const [h, m] = horaAhora().split(":").map(Number);
  const t = Math.max(0, h * 60 + m - 71);
  cambiarDia(dia.id, {
    ejercicios, fecha: hoyLocal(), hora_fin: horaAhora(),
    hora_inicio: dia.hora_inicio ?? `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`,
  });
  irA(`resumen-${dia.id}`);
}
export function reiniciar() {
  const { vista, tema } = leer();
  iniciar(null);
  poner({ vista, tema, ruta: leer().ruta });
  irA("hoy", "atras");
}
