// Datos de ejemplo, con la misma forma que devuelve la API. Todo es relativo a hoy.
import { sumarDias, iso } from "./nucleo.js";

export const LEVANTAMIENTOS = {
  s: "Mid/High Bar Back Squat",
  b: "Flat Bench Press (barra)",
  d: "Conventional Deadlift",
};

// Tabla RTS (server/src/e1rm-sql.ts). En la app real el e1RM llega calculado en la
// respuesta del server; acá se simula esa respuesta.
const TABLA_RTS = [100, 95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9];
export function pctRts(reps) {
  if (reps <= 1) return 100;
  if (reps >= 10) return TABLA_RTS[9];
  const i = Math.floor(reps);
  return TABLA_RTS[i - 1] + (reps - i) * (TABLA_RTS[i] - TABLA_RTS[i - 1]);
}
export function calcularE1rm(s) {
  if (s.real_peso == null || s.real_reps == null || s.real_rpe == null) return null;
  const proy = s.real_reps + 10 - s.real_rpe;
  if (s.real_reps < 1 || s.real_rpe < 5 || proy > 10) return null;
  return { kg: Math.round((s.real_peso * 1000) / pctRts(proy)) / 10, alta: s.real_rpe >= 7 };
}
// Motivo por el que una serie cargada no tiene e1RM (components/E1rmValor.tsx).
export function motivoSinE1rm(s) {
  if (s.real_peso == null || s.real_reps == null) return null;
  if (s.real_rpe == null) return "sin RPE";
  if (s.real_rpe < 5) return "RPE < 5";
  return s.real_reps + 10 - s.real_rpe > 10 ? "> 10 reps" : null;
}

// Músculos por ejercicio: agonista 1, sinergista 0,5 (como v_volumen_por_musculo).
const EJERCICIOS = {
  "Mid/High Bar Back Squat": ["barra", [["Cuádriceps", 1], ["Glúteos", 0.5]]],
  "Flat Bench Press (barra)": ["barra", [["Pecho", 1], ["Tríceps", 0.5], ["Hombro", 0.5]]],
  "Conventional Deadlift": ["barra", [["Isquios", 1], ["Glúteos", 1], ["Espalda", 0.5]]],
  "Romanian Deadlift": ["barra", [["Isquios", 1], ["Glúteos", 0.5]]],
  "Remo con barra": ["barra", [["Espalda", 1], ["Bíceps", 0.5]]],
  "Hip Thrust con barra": ["barra", [["Glúteos", 1]]],
  "Press de hombro sentado con mancuernas": ["mancuerna", [["Hombro", 1], ["Tríceps", 0.5]]],
  "Incline Dumbbell Bench Press": ["mancuerna", [["Pecho", 1], ["Hombro", 0.5]]],
  "Curl inclinado con mancuernas": ["mancuerna", [["Bíceps", 1]]],
  "Curl martillo con mancuernas": ["mancuerna", [["Bíceps", 1]]],
  "Jalón agarre neutro": ["pila", [["Espalda", 1], ["Bíceps", 0.5]]],
  "Extensión de tríceps en polea con cuerda": ["pila", [["Tríceps", 1]]],
  "Vuelos laterales en polea": ["pila", [["Hombro", 1]]],
  "Face Pulls": ["pila", [["Hombro", 1]]],
  "Curl femoral sentado": ["pila", [["Isquios", 1]]],
  "Elevación de pantorrilla sentado": ["pila", [["Pantorrillas", 1]]],
  "Sillón de cuádriceps (Leg Extension)": ["pila", [["Cuádriceps", 1]]],
  "Prensa inclinada 45°": ["pila", [["Cuádriceps", 1], ["Glúteos", 0.5]]],
  "Pallof press en polea (anti-rotación)": ["pila", [["Core", 1]]],
  "Dominadas": ["corporal", [["Espalda", 1], ["Bíceps", 0.5]]],
  "Rueda abdominal": ["corporal", [["Core", 1]]],
};

function azar(semilla) {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r25 = (v) => Math.round(v / 2.5) * 2.5;

export function crearDatos() {
  const hoy = iso(new Date());
  const rnd = azar(19);
  const elegir = (xs) => xs[Math.floor(rnd() * xs.length)];
  let idSemana = 0, idDia = 0, idEj = 0, idSerie = 0;

  const series = (n, reps, rpe, peso) => Array.from({ length: n }, () => ({ reps, rpe, peso }));

  function ejercicio(nombre, seccion, plan, extra = {}) {
    const [implemento, musculos] = EJERCICIOS[nombre];
    const p = plan[0];
    const grupos = [];
    for (const s of plan) {
      const g = grupos[grupos.length - 1];
      if (g && g.reps === s.reps) g.n++;
      else grupos.push({ n: 1, reps: s.reps });
    }
    return {
      id: ++idEj, nombre, seccion, implemento, musculos,
      lev: Object.keys(LEVANTAMIENTOS).find((k) => LEVANTAMIENTOS[k] === nombre) ?? null,
      reps_text: extra.reps_text ?? grupos.map((g) => `${g.n}×${g.reps}`).join(" + "),
      carga_text: p.peso ? `~${String(p.peso).replace(".", ",")} kg` : "peso corporal",
      rpe_text: String(p.rpe).replace(".", ","),
      notas: extra.notas ?? null,
      sets: plan.map((s, i) => ({
        id: ++idSerie, n: i + 1, target_reps: s.reps, target_rpe: s.rpe, target_peso: s.peso,
        real_peso: null, real_reps: null, real_rpe: null,
      })),
    };
  }

  // w = semana absoluta (0…7). El nivel sube de a poco; la última del primer bloque es descarga.
  function plan(w) {
    const S = 160 + w * 1.56, B = 107 + w * 0.95, D = 197 + w * 1.7;
    const desc = w === 4;
    const tope = (max) => ({ reps: 3, rpe: 8, peso: r25(max * 0.863) });
    const back = (max) => ({ reps: 4, rpe: 7.5, peso: r25(max * 0.863 * 0.9) });
    const mk = (max, n) => (desc ? series(3, 4, 6, r25(max * 0.68)) : [tope(max), ...series(n, 4, 7.5, back(max).peso)]);
    const a = Math.floor(w / 2);
    const n = desc ? 2 : 3;
    return [
      { tipo: "Fuerza", titulo: "Banca pesada + espalda",
        warmup: "- 5 min de remo suave\n- Rotación de hombro con banda, 2×12\n- **Barra sola** 2×10 con pausa en el pecho",
        notas: "La primera serie manda. Si sale a RPE 9, bajá 2,5 kg en las que siguen.",
        ej: [
          ["Flat Bench Press (barra)", "main", mk(B, 3), { notas: "**Pausa de un segundo** en el pecho en todas.\n- Pies firmes, no despegues los glúteos\n- Bajá la barra al esternón" }],
          ["Remo con barra", "accesorio", series(n, 8, 8, 70 + a * 2.5)],
          ["Press de hombro sentado con mancuernas", "accesorio", series(n, 10, 8, 22 + a), { reps_text: "3×8-10" }],
          ["Jalón agarre neutro", "accesorio", series(n, 10, 8, 60 + a * 2.5), { reps_text: "3×10-12" }],
          ["Extensión de tríceps en polea con cuerda", "accesorio", series(n, 12, 9, 25 + a * 2.5), { reps_text: "3×12-15" }],
        ] },
      { tipo: "Fuerza", titulo: "Peso muerto + isquios",
        warmup: "- Bisagra con palo, 2×10\n- Puente de glúteo, 2×12\n- Subidas hasta la serie tope",
        notas: "Straps solo de la segunda serie en adelante.",
        ej: [
          ["Conventional Deadlift", "main", mk(D, 2), { notas: "Sacale la holgura a la barra **antes** de tirar.\n- Si se redondea la lumbar, cortá ahí" }],
          ["Romanian Deadlift", "accesorio", series(n, 8, 7.5, 100 + a * 5)],
          ["Curl femoral sentado", "accesorio", series(n, 12, 9, 45 + a * 2.5), { reps_text: "3×10-12" }],
          ["Elevación de pantorrilla sentado", "accesorio", series(n, 15, 9, 40 + a * 5), { reps_text: "3×12-15" }],
          ["Rueda abdominal", "core", series(desc ? 1 : 2, 10, 8, 0)],
        ] },
      { tipo: "Volumen", titulo: "Banca volumen + hombro",
        warmup: "- Rotación de hombro con banda, 2×12\n- Barra sola 2×10",
        notas: "Día liviano a propósito. Que todas las reps se vean iguales.",
        ej: [
          ["Flat Bench Press (barra)", "main", series(desc ? 2 : 4, 6, 7, r25(B * 0.762))],
          ["Incline Dumbbell Bench Press", "accesorio", series(n, 10, 8, 28 + a), { reps_text: "3×8-10" }],
          ["Vuelos laterales en polea", "accesorio", series(n, 15, 9, 7.5 + a * 1.25), { reps_text: "3×12-15" }],
          ["Face Pulls", "accesorio", series(n, 15, 8, 25 + a * 2.5), { reps_text: "3×15" }],
          ["Curl inclinado con mancuernas", "accesorio", series(n, 10, 9, 12 + a), { reps_text: "3×10-12" }],
        ] },
      { tipo: "Fuerza", titulo: "Sentadilla pesada + cuádriceps",
        warmup: "- 5 min de bici\n- Movilidad de tobillo, 2×10 por lado\n- **Sentadilla con barra sola** 2×8, pausa abajo\n- Subidas hasta la serie tope",
        notas: "Hoy buscamos la serie tope. Si llegaste con la pierna cargada (Trac 1 o 2), quedate en **142,5** y avisame en las notas.",
        ej: [
          ["Mid/High Bar Back Squat", "main", mk(S, 3), { notas: "Serie tope de 3 a **RPE 8**: tienen que quedar dos en el tanque.\n- Tomá aire arriba, no en el camino\n- Cinturón desde los 120 kg" }],
          ["Prensa inclinada 45°", "accesorio", series(n, 10, 8, 180 + a * 10), { reps_text: "3×8-10" }],
          ["Sillón de cuádriceps (Leg Extension)", "accesorio", series(n, 12, 9, 55 + a * 2.5), { reps_text: "3×12-15" }],
          ["Dominadas", "accesorio", series(n, 7, 8, 5 + a * 1.25), { reps_text: "3×6-8", notas: "El peso es el lastre." }],
          ["Pallof press en polea (anti-rotación)", "core", series(2, 12, 7, 15)],
        ] },
      { tipo: "A", titulo: "Sentadilla técnica + glúteo",
        warmup: "- Movilidad de cadera, 5 min\n- Barra sola 2×8",
        notas: "Opción A si dormiste bien. Si no, cambiá la sentadilla por la prensa del Día 4.",
        ej: [
          ["Mid/High Bar Back Squat", "main", series(3, 5, 6, r25(S * 0.7)), { notas: "Técnica: a RPE 6 el e1RM queda con **confianza baja** y no cuenta para el mejor." }],
          ["Hip Thrust con barra", "accesorio", series(n, 8, 8, 120 + a * 5)],
          ["Curl martillo con mancuernas", "accesorio", series(n, 12, 9, 14 + a), { reps_text: "3×10-12" }],
          ["Rueda abdominal", "core", series(2, 10, 8, 0)],
        ] },
    ];
  }

  const NOTAS_SEMANA = [
    "Semana de entrada. Nada tiene que sentirse pesado todavía.",
    "Subimos 2,5 kg en los básicos. Los accesorios quedan igual.",
    "Misma estructura. Buscá una rep más en los accesorios antes de subir peso.",
    "La más dura del bloque. Dormí.",
    "**Descarga.** Todo a RPE 6. Es parte del plan, no la saltees.",
    "Arranca **Intensificación**: menos reps, más peso.\n- Series tope de 3 en los tres básicos\n- Accesorios a RPE 8-9",
    "Subimos la serie tope. Los descansos entre series pesadas van de 3 a 4 minutos.",
    "Tercera semana del bloque. **La sentadilla viene muy bien**, el Día 4 es para probarla.\n- Banca: seguimos con pausa\n- Si el sueño baja de 3 dos días seguidos, sacá la última serie de cada accesorio\n- El peso muerto queda en dos series de descarga",
  ];
  const OFF = [0, 1, 3, 5, 7];
  const OFF_ACTUAL = [-6, -5, -2, 0, null];
  const duracion = [68, 61, 57, 74, 52];

  const semanas = [];
  for (let w = 0; w < 8; w++) {
    const meso_id = w < 5 ? 1 : 2;
    const actual = w === 7;
    const inicio = sumarDias(hoy, -6 - 9 * (7 - w));
    const id = ++idSemana;
    const dias = plan(w).map((d, i) => {
      const hecho = !actual || i < 3;
      const fecha = actual ? (OFF_ACTUAL[i] < 0 ? sumarDias(hoy, OFF_ACTUAL[i]) : null) : sumarDias(inicio, OFF[i]);
      const ejercicios = d.ej.map((e) => ejercicio(...e));
      if (hecho) {
        for (const e of ejercicios) {
          for (const s of e.sets) {
            const ultima = s.n === e.sets.length;
            // Alguna serie salteada de vez en cuando: la adherencia real no es 100 %.
            if (e.seccion !== "main" && ultima && rnd() < 0.09) continue;
            s.real_peso = s.target_peso;
            s.real_reps = s.target_reps - (e.seccion !== "main" && ultima && rnd() < 0.3 ? 1 : 0);
            s.real_rpe = Math.min(10, s.target_rpe + (e.seccion === "main" && s.n === 1 ? elegir([0, 0, 0.5, 0.5, 1]) : elegir([0, 0, 0.5])));
          }
        }
      }
      const h = elegir([17, 18, 18, 19]), m = Math.floor(rnd() * 50) + 5;
      const fin = h * 60 + m + duracion[i] + Math.floor(rnd() * 12);
      const hhmm = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
      return {
        id: ++idDia, semana_id: id, dia: i + 1, tipo: d.tipo, titulo: d.titulo, warmup: d.warmup, notas: d.notas,
        notas_atleta: actual && i === 1 ? "El agarre se abrió en la última. Espalda bien." : null,
        fecha, hora_inicio: hecho ? hhmm(h * 60 + m) : null, hora_fin: hecho ? hhmm(fin) : null, ejercicios,
      };
    });
    semanas.push({
      id, meso_id, semana: w < 5 ? w + 1 : w - 4,
      nombre: ["Entrada", "Acumulación", "Acumulación", "Pico de volumen", "Descarga", "Entrada", "Intensificación", "Intensificación"][w],
      bloque: w < 5 ? `Semana ${w + 1} de 5` : `Semana ${w - 4} de 5`,
      notas: NOTAS_SEMANA[w], dias,
    });
  }

  // La mejor marca de banca quedó unas semanas atrás, así se ven los dos casos (actual ≠ mejor).
  const pico = semanas[3].dias[0].ejercicios[0].sets[0];
  Object.assign(pico, { real_peso: 100, real_reps: 4, real_rpe: 8.5 });

  const mesos = [
    { id: 2, nombre: "Intensificación", objetivo: "Subir los tres básicos con series tope de 3" },
    { id: 1, nombre: "Acumulación", objetivo: "Base de volumen" },
  ];

  /* ---------- Trac ---------- */
  const trac = {};
  for (let i = 1; i <= 45; i++) {
    if (rnd() < 0.12) continue;
    const base = 3.6 + Math.sin(i / 4) * 0.7;
    const v = () => Math.min(5, Math.max(1, Math.round(base + (rnd() - 0.5) * 1.8)));
    trac[sumarDias(hoy, -i)] = {
      fatiga_pierna: v(), fatiga_empuje: v(), fatiga_traccion: v(), sueno: v(), recuperacion: v(), motivacion: v(), tecnica: v(),
    };
  }

  /* ---------- Nutrición ---------- */
  const objetivos = [
    { desde: sumarDias(hoy, -60), kcal: 2600, proteina_g: 170, carbohidratos_g: 305, grasas_g: 78,
      nota: "Mantenimiento. Proteína repartida en cuatro comidas." },
    { desde: sumarDias(hoy, -6), kcal: 2750, proteina_g: 175, carbohidratos_g: 335, grasas_g: 79,
      nota: "**Superávit corto** para acompañar la intensificación.\n- El extra va en carbohidratos, antes y después de entrenar\n- Si el peso sube más de 0,4 kg por semana, volvemos a 2.600" },
  ];
  const ingesta = {};
  const comentarios = ["la cena fue a ojo", "asado, calculado por arriba", "almorcé afuera", null, null, null, null, null];
  for (let i = 1; i <= 40; i++) {
    if (i !== 1 && rnd() < 0.14) continue;
    const f = sumarDias(hoy, -i);
    const o = i <= 6 ? objetivos[1] : objetivos[0];
    const p = Math.round(o.proteina_g * (0.88 + rnd() * 0.2));
    const c = Math.round(o.carbohidratos_g * (0.82 + rnd() * 0.32));
    const g = Math.round(o.grasas_g * (0.82 + rnd() * 0.42));
    ingesta[f] = { kcal: Math.round((4 * p + 4 * c + 9 * g) / 5) * 5, proteina_g: p, carbohidratos_g: c, grasas_g: g, comentario: elegir(comentarios) };
  }
  ingesta[hoy] = { kcal: 2130, proteina_g: 141, carbohidratos_g: 254, grasas_g: 61, comentario: "falta la cena" };

  const pasos = {};
  for (let i = 1; i <= 40; i++) if (rnd() > 0.06) pasos[sumarDias(hoy, -i)] = Math.round(5200 + rnd() * 6800);

  /* ---------- Cuerpo ---------- */
  const cuerpo = [];
  for (let i = 88; i >= 0; i--) {
    const medir = i % 14 === 4;
    if (!medir && i !== 1 && rnd() < 0.38) continue;
    if (i === 0) continue;
    const t = (88 - i) / 88;
    const kg = 82.1 + t * 1.9 + Math.sin(i / 6) * 0.25 + (rnd() - 0.5) * 0.9;
    cuerpo.push({
      fecha: sumarDias(hoy, -i), peso_kg: Math.round(kg * 10) / 10,
      brazo_cm: medir ? Math.round((37.2 + t * 0.9 + rnd() * 0.2) * 10) / 10 : null,
      pierna_cm: medir ? Math.round((59.4 + t * 1.3 + rnd() * 0.3) * 10) / 10 : null,
      abdomen_cm: medir ? Math.round((85.6 - t * 0.9 + rnd() * 0.3) * 10) / 10 : null,
      notas: null,
    });
  }

  return { mesos, semanas, trac, objetivos, ingesta, pasos, cuerpo };
}

/* ---------- Vocabulario de Trac (constants/trac.ts) ---------- */
const FATIGA = ["Fatiga severa, muy incómoda", "Fatiga significativa, incómoda", "Fatiga moderada, manejable", "Leve fatiga, apenas perceptible", "Sin fatiga ni rigidez"];
export const TRAC = [
  { grupo: "Dolor muscular", items: [
    { key: "fatiga_pierna", label: "Pierna", largo: "Fatiga de pierna", op: FATIGA },
    { key: "fatiga_empuje", label: "Empuje", largo: "Fatiga de empuje", op: FATIGA },
    { key: "fatiga_traccion", label: "Tracción", largo: "Fatiga de tracción", op: FATIGA },
  ] },
  { grupo: "Recuperación", items: [
    { key: "sueno", label: "Sueño", largo: "Sueño", op: ["Dormí muy mal", "Dormí mal", "Dormí aceptable", "Dormí bien", "Dormí muy bien"] },
    { key: "recuperacion", label: "Recup.", largo: "Recuperación", op: ["Completamente exhausto", "Muy cansado", "Algo cansado", "Moderadamente fresco", "Muy fresco"] },
    { key: "motivacion", label: "Motiv.", largo: "Motivación", op: ["Sin motivación", "Ligeramente motivado", "Algo motivado", "Moderadamente motivado", "Muy motivado"] },
    { key: "tecnica", label: "Técnica", largo: "Técnica", op: ["Muy incómodo técnicamente", "Un poco incómodo técnicamente", "Algo cómodo técnicamente", "Mayormente cómodo técnicamente", "Muy cómodo técnicamente"] },
  ] },
];
export const TRAC_ITEMS = TRAC.flatMap((g) => g.items);

export const PERIMETROS = [
  { key: "brazo_cm", label: "Brazo", protocolo: "Brazo derecho flexionado y contraído, en el punto más grueso del bíceps." },
  { key: "pierna_cm", label: "Pierna", protocolo: "Muslo derecho, a mitad entre ingle y rodilla, de pie." },
  { key: "abdomen_cm", label: "Abdomen", protocolo: "A la altura del ombligo, relajado, tras exhalar, en ayunas." },
];
export const MACROS = [
  { key: "proteina_g", label: "Proteína", kcal: 4, color: "rojo" },
  { key: "carbohidratos_g", label: "Carbohidratos", kcal: 4, color: "azul" },
  { key: "grasas_g", label: "Grasas", kcal: 9, color: "amarillo" },
];
