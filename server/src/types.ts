// Tipos del dominio compartidos por el backend.

export interface Exercise {
  id: number;
  nombre: string;
  categoria: string;
  rastrea_e1rm: 0 | 1 | null; // NULL en ejercicios que no corrieron el seed de la enciclopedia
}

// === Enciclopedia de ejercicios (ver docs/adr/0001) ===
// Vocabularios controlados — documentados acá como referencia rápida del tipo
// (TEXT libre en la columna SQL), pero la fuente de verdad en RUNTIME es
// server/src/validacion/ejercicio.ts: POST/PATCH /api/exercises y el seed
// (validarCatalogo) los validan desde ahí, no confían en el tipo de TS.
//   implemento:         barra | mancuerna | polea | maquina | smith | peso_corporal | banda | kettlebell
//   tipo_variante:       angulo | agarre | postura | tempo | pausa | rom | resistencia_acomodada | implemento | unilateral
//   mecanica:            compuesto | aislamiento
//   fuerza:              empuje | traccion | estatico
//   sesgo_longitud:      alargado | medio | acortado   (criterio de desempate, no ley — ver ADR)
//   perfil_resistencia:  ascendente | descendente | campana | constante
//   cadena:              abierta | cerrada
//   rol (en EjercicioMusculo): agonista | sinergista | estabilizador

export interface Musculo {
  id: number;
  nombre: string;
  nombre_en: string | null;
  grupo: string;
  region: string | null;
  biarticular: 0 | 1;
  n_ejercicios: number;
}

export interface Patron {
  id: number;
  nombre: string;
  plano: string | null;
  descripcion: string | null;
  n_ejercicios: number;
}

// Fila de GET /api/exercises?musculo_id=X — forma compacta + el rol de ese
// ejercicio para el músculo filtrado.
export interface ExerciseConRol extends Exercise {
  rol: string;
  orden: number;
  fraccion_volumen: number;
}

export interface EjercicioMusculo {
  id: number;
  exercise_id: number;
  musculo_id: number;
  rol: string;
  orden: number;
  fraccion_volumen: number;
}

// Detalle completo de un ejercicio: identidad, biomecánica y su grilla muscular
// propia (cada variante lleva la suya, no la hereda del padre — ver ADR).
export interface ExerciseDetalle extends Exercise {
  patron_id: number | null;
  patron_nombre: string | null;
  ejercicio_padre_id: number | null;
  ejercicio_padre_nombre: string | null;
  tipo_variante: string | null;
  transferencia: number | null;
  proposito: string | null;
  implemento: string | null;
  barra_kg: number | null; // barra vacía; solo en barra recta, null = no mostrar discos
  angulo_grados: number | null;
  agarre: string | null;
  postura: string | null;
  unilateral: 0 | 1 | null;
  mecanica: string | null;
  fuerza: string | null;
  sesgo_longitud: string | null;
  perfil_resistencia: string | null;
  cadena: string | null;
  carga_axial: 0 | 1 | null;
  costo_fatiga: number | null;
  demanda_estabilidad: number | null;
  demanda_tecnica: number | null;
  rastrea_e1rm: 0 | 1 | null;
  es_competitivo: 0 | 1 | null;
  notas_tecnicas: string | null;
  contraindicaciones: string | null;
  cues: string | null;
  variantes: Array<{ id: number; nombre: string; tipo_variante: string | null }>;
  musculos: Array<{
    musculo_id: number;
    nombre: string;
    grupo: string;
    rol: string;
    orden: number;
    fraccion_volumen: number;
  }>;
}

// Grilla muscular de entrada: musculo_id (no slug) + rol + fraccion. El orden
// del array ES el `orden` de la tabla (1 = mayor contribución) — mismo
// contrato que MusculoRef en el seed, pero por id en vez de por slug.
export interface MusculoGridInput {
  musculo_id: number;
  rol: string;
  fraccion_volumen: number;
}

// POST /api/exercises — mismos campos obligatorios que un ejercicio curado a
// mano (ver SeedEjercicio): un ejercicio de la API es indistinguible en
// calidad de uno del catálogo curado. rastrea_e1rm/es_competitivo NO están acá
// a propósito: no son editables por API (ver validacion/ejercicio-db.ts).
export interface NewExerciseInput {
  nombre: string;
  categoria: string;
  patron_id: number;
  ejercicio_padre_id?: number | null;
  tipo_variante?: string | null;
  transferencia?: number | null;
  proposito?: string | null;
  implemento: string;
  barra_kg?: number | null;
  angulo_grados?: number | null;
  agarre?: string | null;
  postura?: string | null;
  unilateral?: boolean;
  mecanica: string;
  fuerza: string;
  sesgo_longitud: string;
  perfil_resistencia?: string;
  cadena?: string;
  carga_axial?: boolean;
  costo_fatiga: number;
  demanda_estabilidad: number;
  demanda_tecnica: number;
  notas_tecnicas?: string | null;
  contraindicaciones?: string | null;
  cues?: string | null;
  musculos: MusculoGridInput[];
}

// PATCH /api/exercises/:id — todos opcionales (merge parcial: `undefined` no
// toca el campo, `null` explícito lo limpia). `musculos` ausente no toca la
// grilla; presente reemplaza la grilla entera (nunca un merge fila a fila).
export type UpdateExerciseInput = Partial<Omit<NewExerciseInput, "musculos">> & {
  musculos?: MusculoGridInput[];
};

// Vista v_volumen_por_musculo — reemplaza a WeeklyVolume/volumen_por_categoria
// una vez que ejercicio_musculos está poblada (fase 2). Una fila por (semana de
// programa, músculo); distingue lo prescrito de lo hecho.
export interface VolumenMusculo {
  /** ISO (%Y-%W) de la semana. NULL si todavía no se entrenó ningún día. No es
   *  clave: dos semanas de programa distintas pueden caer en la misma ISO. */
  semana: string | null;
  semana_programa: number; // se reinicia por mesociclo
  mesociclo_id: number | null;
  week_id: number; // clave real: desambigua semana 1 del meso 1 vs. semana 1 sin meso
  semana_creada: string;
  musculo_id: number;
  musculo: string;
  grupo: string;
  series_programadas: number;
  series_completadas: number;
}

// === Registro corporal: peso y Perímetros de una fecha (uno por fecha, upsert) ===
export interface RegistroCorporal {
  id: number;
  fecha: string; // YYYY-MM-DD
  peso_kg: number; // siempre > 0
  brazo_cm: number | null; // Perímetros: opcionales, > 0 si vienen (ver Protocolo de medición)
  pierna_cm: number | null;
  abdomen_cm: number | null;
  notas: string | null;
  creado_en: string;
  actualizado_en: string;
}

// PUT /api/cuerpo — peso obligatorio; perímetros y notas opcionales (no mandarlos los borra).
export interface UpsertRegistroCorporalInput {
  fecha: string;
  peso_kg: number;
  brazo_cm?: number | null;
  pierna_cm?: number | null;
  abdomen_cm?: number | null;
  notas?: string | null;
}

// Fila del bloque `peso_corporal` de GET /coach/analisis (registros de la ventana ?dias=N).
export type RegistroCorporalAnalisis = Pick<
  RegistroCorporal,
  "fecha" | "peso_kg" | "brazo_cm" | "pierna_cm" | "abdomen_cm" | "notas"
> & { pm_7d: number };

// === Mesociclos: agrupador de semanas ===
export interface Mesociclo {
  id: number;
  nombre: string;
  objetivo: string | null;
  notas: string | null;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  orden: number;
  fecha_creada: string;
}

export interface MesocicloConSemanas extends Mesociclo {
  n_semanas: number;
}

export interface NewMesocicloInput {
  nombre: string;
  objetivo?: string | null;
  notas?: string | null;
  fecha_inicio?: string | null;
  fecha_fin?: string | null;
}

export interface UpdateMesocicloInput {
  nombre?: string;
  objetivo?: string | null;
  notas?: string | null;
  fecha_inicio?: string | null;
  fecha_fin?: string | null;
  orden?: number;
}

// === Programa estructurado ===
export type Seccion = "main" | "accesorio" | "core";

// Objetivo nutricional tal como se guarda en la semana (ADR 0003). Los cuatro valores van
// siempre juntos: o están los cuatro o ninguno. Lo escribe solo el coach.
export interface ObjetivoNutricionalSemana {
  objetivo_kcal: number | null;
  objetivo_proteina_g: number | null;
  objetivo_carbohidratos_g: number | null;
  objetivo_grasas_g: number | null;
  nota_nutricional: string | null;   // Nota nutricional (separada de `notas`, que es de entrenamiento)
  objetivos_pautados_en: string | null; // YYYY-MM-DD: desde cuándo rige dentro de su semana
}

export interface ProgramWeek extends ObjetivoNutricionalSemana {
  id: number;
  semana: number;
  nombre: string | null;
  bloque: string | null;
  notas: string | null;
  fecha_creada: string;
  activa: number;
  mesociclo_id: number | null;
}

/** GET /program/weeks?avance=1 */
export interface ProgramWeekConAvance extends ProgramWeek {
  n_series: number;
  n_series_hechas: number;
  series_hechas_ids: number[];
}

export interface ProgramDay {
  id: number;
  week_id: number;
  dia: number;
  tipo: string | null;
  titulo: string | null;
  warmup: string | null;
  notas: string | null; // canal del coach (read-only para el atleta, se renderiza con CoachNotes)
  notas_atleta: string | null; // canal del atleta (textarea editable)
  fecha: string | null; // se autosetea al completar la primera serie; editable a mano
  hora_inicio: string | null;
  hora_fin: string | null;
  orden: number;
}

export interface ProgramExercise {
  id: number;
  day_id: number;
  exercise_id: number | null;
  nombre_libre: string | null;
  seccion: Seccion;
  reps_text: string | null;
  carga_text: string | null;
  rpe_text: string | null;
  notas: string | null;
  orden: number;
}

export interface ProgramSet {
  id: number;
  program_exercise_id: number;
  n_serie: number;
  target_reps: number | null;
  target_rpe: number | null;
  target_peso: number | null;
  real_peso: number | null;
  real_reps: number | null;
  real_rpe: number | null;
  hecha: number;
  notas: string | null;
  rir: number | null; // derivado en v_program_sets_e1rm: MAX(0, ROUND(10 - real_rpe))
}

// Confianza del e1RM (ADR 0002): 'alta' con RPE ≥ 7; 'baja' con RPE 5–6,5 (se muestra
// marcada, pero no cuenta para el mejor e1RM ni para la tendencia). null = sin e1RM.
export type E1rmConfianza = "alta" | "baja";

// Vistas agregadas devueltas por la API:
export interface ProgramDayCard extends ProgramDay {
  nombre_ejercicios: string; // "Squat + Bench"
  n_ejercicios: number;
  n_series: number;
  n_series_hechas: number;
  series_hechas_ids: number[]; // cuáles son las hechas (ver registro de series en el client)
}

export interface ProgramWeekDetail extends ProgramWeek {
  days: ProgramDayCard[];
}

export interface ProgramExerciseCard extends ProgramExercise {
  nombre: string;     // exercise.nombre o nombre_libre
  rastrea_e1rm: 0 | 1;
  n_series: number;
  n_series_hechas: number;
  series_hechas_ids: number[]; // cuáles son las hechas (ver registro de series en el client)
}

export interface ProgramDayDetail extends ProgramDay {
  nombre_semana: string | null;
  semana: number;
  exercises: ProgramExerciseCard[];
}

export interface ProgramExerciseDetail extends ProgramExercise {
  nombre: string;
  rastrea_e1rm: 0 | 1;
  dia: number;
  week_id: number;
  implemento: string | null; // null en los de nombre libre
  barra_kg: number | null; // ver ExerciseDetalle
  tipo: string | null;
  // e1rm: de v_program_sets_e1rm (RPE + tabla RTS). null sin RPE, con RPE < 5 o si
  // proyecta > 10 reps al fallo.
  sets: Array<ProgramSet & { e1rm: number | null; e1rm_confianza: E1rmConfianza | null; tonelaje: number | null }>;
}

/** Lo que PATCH /program/sets/:id suma a la serie. Récord: ver GLOSSARY.md. */
export interface RecordDeSerie {
  es_record: boolean;
  /** Mejor e1RM de confianza alta del ejercicio sin contar esta serie. null si no compite por un
   *  Récord (otro ejercicio, sin e1RM de confianza alta) o si no hay otra con qué comparar. */
  mejor_e1rm_anterior: number | null;
}

/** GET /program/hoy */
export interface DiaQueToca {
  fecha: string; // hoy, en la zona del atleta
  week_id: number | null; // última semana creada
  day_id: number | null; // null: no quedan días sin empezar
}

// GET /program/days/:id/resumen
export interface ResumenDia {
  day_id: number;
  n_series: number;
  n_series_hechas: number;
  duracion_min: number | null; // null si falta la hora de inicio o la de fin
  tonelaje: number;
  /** Récords que siguen vigentes: si después se superó, ya no está acá. */
  records: Array<{ exercise_id: number; nombre: string; e1rm: number; anterior: number }>;
}

// Inputs
export interface UpdateProgramSetInput {
  real_peso?: number | null;
  real_reps?: number | null;
  real_rpe?: number | null;
  hecha?: boolean;
  notas?: string | null;
  cargada_en?: string | null; // ISO 8601 con zona: cuándo se cargó, si se envía más tarde (ADR 0004)
}

export interface NewProgramWeekInput {
  semana: number;
  nombre?: string | null;
  bloque?: string | null;
  notas?: string | null;
  mesociclo_id?: number | null;
  // Objetivo nutricional opcional: si viene, los cuatro valores juntos. También por PATCH.
  objetivo_kcal?: number;
  objetivo_proteina_g?: number;
  objetivo_carbohidratos_g?: number;
  objetivo_grasas_g?: number;
  nota_nutricional?: string | null;
  objetivos_pautados_en?: string; // default: hoy
  days: Array<{
    dia: number;
    tipo?: string | null;
    titulo?: string | null;
    warmup?: string | null;
    notas?: string | null; // notas del coach para el día (no confundir con la notas de semana, arriba)
    exercises: Array<{
      exercise_id?: number | null;
      nombre_libre?: string | null;
      seccion?: Seccion;
      reps_text?: string | null;
      carga_text?: string | null;
      rpe_text?: string | null;
      notas?: string | null;
      sets: Array<{
        n_serie: number;
        target_reps?: number | null;
        target_rpe?: number | null;
        target_peso?: number | null;
      }>;
    }>;
  }>;
}

// PATCH /program/sets/:id/target — el coach corrige la prescripción de una serie ya creada.
export interface UpdateProgramSetTargetInput {
  target_reps?: number | null;
  target_rpe?: number | null;
  target_peso?: number | null;
}

// POST /program/days/:id/exercises/reorder — reasigna orden 0..n-1 según el array.
export interface ReorderExercisesInput {
  ids: number[];
}

// === Trac: tracker diario de bienestar/recuperación (independiente de sessions) ===
export interface TracEntry {
  id: number;
  fecha: string; // YYYY-MM-DD
  fatiga_pierna: number | null;
  fatiga_empuje: number | null;
  fatiga_traccion: number | null;
  sueno: number | null; // cómo siente que durmió (1–5). Hasta noviembre de 2026: "descanso/alimentación"
  recuperacion: number | null;
  motivacion: number | null;
  tecnica: number | null;
  creado_en: string;
  actualizado_en: string;
}

export interface UpsertTracInput {
  fecha: string;
  fatiga_pierna?: number | null;
  fatiga_empuje?: number | null;
  fatiga_traccion?: number | null;
  sueno?: number | null; // cómo siente que durmió (1–5). Hasta noviembre de 2026: "descanso/alimentación"
  recuperacion?: number | null;
  motivacion?: number | null;
  tecnica?: number | null;
}

// === Ingesta diaria: lo que el atleta comió en una fecha (una por fecha, upsert) ===
// Una fecha sin fila significa "no cargado", nunca "0 kcal".
export interface IngestaDiaria {
  id: number;
  fecha: string; // YYYY-MM-DD
  kcal: number;
  proteina_g: number;
  carbohidratos_g: number;
  grasas_g: number;
  comentario: string | null;
  creado_en: string;
  actualizado_en: string;
}

// PUT /api/ingesta — los cuatro valores son obligatorios (enteros ≥ 0).
export interface UpsertIngestaDiariaInput {
  fecha: string;
  kcal: number;
  proteina_g: number;
  carbohidratos_g: number;
  grasas_g: number;
  comentario?: string | null;
}

// === Objetivo nutricional: lo pauta el coach en una Semana de programa (ADR 0003) ===
// El que rige en una fecha: el de la semana de esa fecha o, si no tiene o lo pautó después,
// el de la semana anterior más reciente que sí (ver server/src/calendario.ts).
export interface ObjetivoNutricional {
  week_id: number;     // semana donde se pautó (puede ser anterior a la de la fecha: herencia)
  kcal: number;
  proteina_g: number;
  carbohidratos_g: number;
  grasas_g: number;
  nota: string | null; // Nota nutricional del coach (markdown corto)
  pautado_en: string;  // YYYY-MM-DD: objetivos_pautados_en de la semana
}

// GET /api/nutricion/dia?fecha= — vista del día de Nutrición.
export interface NutricionDia {
  fecha: string;
  ingesta: IngestaDiaria | null;
  objetivo: ObjetivoNutricional | null;
  pasos: PasosDiarios | null; // solo lectura: los manda el atajo de iOS
}

// Fila de GET /api/nutricion/rango?desde=&hasta= — una por fecha, cargada o no.
export type NutricionRangoDia = Pick<NutricionDia, "fecha" | "ingesta" | "objetivo">;

// Fila del bloque `ingesta_diaria` de GET /coach/analisis (solo fechas cargadas), con el
// objetivo que regía ese día (null si todavía no había ninguno).
export type IngestaDiariaAnalisis = Pick<
  IngestaDiaria,
  "fecha" | "kcal" | "proteina_g" | "carbohidratos_g" | "grasas_g" | "comentario"
> & { objetivo: ObjetivoNutricional | null };

// Respuesta de /api/stats
export interface BasicE1rm {
  exercise_id: number;
  nombre: string;
  mejor_e1rm: number | null;   // PR histórico. null = nunca tuvo una serie con peso+reps
  mejor_fecha: string | null;  // YYYY-MM-DD del día del PR
  actual_e1rm: number | null;  // mejor de las últimas sesiones de ESE básico
  ultima_fecha: string | null; // último día entrenado
  /** El mejor e1RM de cada una de las últimas 12 sesiones, de la más vieja a la más nueva. */
  ultimas_sesiones: Array<{ fecha: string; e1rm: number }>;
}

export interface WeightTrendPoint {
  fecha: string;
  peso_kg: number;
  promedio_movil_7d: number;
}

export interface WeeklyVolume {
  semana: string; // ISO week label (YYYY-WW)
  series_basicos: number;
  series_accesorios: number;
}

export interface Stats {
  basicos: BasicE1rm[];
  tendencia_peso: WeightTrendPoint[];
  volumen_semanal: WeeklyVolume[];
}

// === Coach (adherencia) ===
export interface AdherenciaPorPosicion {
  posicion: number;
  dias: number;
  series_programadas: number;
  series_completadas: number;
  pct: number;
}

export interface AdherenciaPorLargo extends AdherenciaPorPosicion {
  n_ejercicios_dia: number;
}

export interface AdherenciaPorEjercicio {
  nombre: string;
  dias: number;
  posicion_prom: number;
  series_programadas: number;
  series_completadas: number;
  pct: number;
}

export interface AdherenciaResponse {
  ventana_dias: number;
  dias_analizados: number;
  por_posicion: AdherenciaPorPosicion[];
  por_largo_de_dia: AdherenciaPorLargo[];
  por_ejercicio: AdherenciaPorEjercicio[];
}

// === Coach (progresion_basicos, bloque de /analisis) ===
// Una fila por combinación (nombre, fecha, peso_kg, reps, RPE) — no por serie ni por
// sesión. Top set + back-off del mismo día quedan como filas separadas, y la misma carga
// a RPE distinto también (el e1RM depende del RPE). rpe_min/rpe_max se conservan por
// compatibilidad: dentro de una fila son iguales. Incluye filas de confianza baja.
// Mejor e1RM histórico de un básico (solo confianza alta) y la serie que lo dio.
// fecha/dias_desde son null si el día de esa serie no tiene fecha (dato viejo);
// mejor_e1rm_ventana es null si no hubo series de confianza alta dentro de ?dias=N.
export interface MejorE1rmBasico {
  nombre: string;
  mejor_e1rm: number;
  fecha: string | null;
  week_id: number;
  dia: number;
  peso_kg: number;
  reps: number;
  rpe: number;
  dias_desde: number | null;
  mejor_e1rm_ventana: number | null;
}

export interface ProgresionBasico {
  nombre: string;
  fecha: string;
  peso_kg: number;
  reps: number;
  e1rm: number;
  e1rm_confianza: E1rmConfianza;
  rpe_min: number | null;
  rpe_max: number | null;
  n_series: number;
}

// === Coach (/analisis?incluir=accesorios) ===
// Doble progresión de los accesorios sin bajar día por día. Forma acordada con el coach:
// compacta a propósito (tuplas, sin targets por serie ni notas). Para el detalle de un
// ejercicio (e1RM, tonelaje, RIR) está GET /coach/progresion/:exercise_id.

/** [reps, peso_kg, rpe] de una serie hecha. rpe null si no se registró. */
export type AccesorioSerie = [number, number, number | null];

// Una sesión = un program_exercise (una prescripción), no un día calendario: cada
// prescripción trae su propio rango pautado.
export interface AccesorioSesion {
  fecha: string; // YYYY-MM-DD, nunca null
  week_id: number;
  dia: number;
  rango_objetivo: string | null; // program_exercises.reps_text, ej. "12-15"
  series: AccesorioSerie[]; // solo las hechas, en orden de serie
}

export interface AccesorioAnalisis {
  exercise_id: number;
  nombre: string;
  sesiones: AccesorioSesion[]; // orden cronológico ascendente
}

// === Coach (GET /coach/progresion/:exercise_id) ===
// La historia de UN ejercicio de la library, sesión por sesión. A diferencia de
// ProgresionBasico (bloque de /analisis, limitado a rastrea_e1rm = 1 y con una fila
// por combinación de carga), este cubre CUALQUIER ejercicio y anida las series dentro
// de su sesión — la lista `sesiones` en orden ascendente ES la curva de progresión.

export interface ProgresionEjercicioSerie {
  day_id: number; // el program_day del que salió: dos days distintos pueden compartir sesión
  n_serie: number;
  peso_kg: number;
  reps: number;
  rpe: number | null;
  rir: number | null; // derivado en la vista: MAX(0, ROUND(10 - real_rpe))
  e1rm: number | null; // de v_program_sets_e1rm, nunca recalculado. null = sin e1RM
  e1rm_confianza: E1rmConfianza | null;
  tonelaje: number; // idem: real_peso * real_reps
}

// Una sesión = un DÍA CALENDARIO de ese ejercicio. El mismo ejercicio prescrito dos
// veces en el mismo día se fusiona acá en una sola sesión (por eso day_ids es array).
export interface ProgresionEjercicioSesion {
  fecha: string; // YYYY-MM-DD. Nunca null: se filtran los días sin fecha.
  day_ids: number[]; // >1 elemento = hubo fusión de dos program_days
  n_series: number; // series completadas (hecha=1 con peso Y reps)
  /** Máximo e1RM de confianza alta de la sesión (null si no hubo ninguno). OJO:
   *  mejor_e1rm y mejor_tonelaje son máximos INDEPENDIENTES — pueden venir de series
   *  distintas. No son "la mejor serie". */
  mejor_e1rm: number | null;
  mejor_tonelaje: number;
  tonelaje_total: number; // volumen real de la sesión (suma, no máximo)
  rpe_min: number | null; // null si ninguna serie registró RPE
  rpe_max: number | null;
  series: ProgresionEjercicioSerie[];
}

export interface ProgresionEjercicio {
  ventana_dias: number;
  ejercicio: {
    id: number;
    nombre: string;
    categoria: string;
    mecanica: string | null;
    implemento: string | null;
    patron: string | null;
    /** 1 = movimiento de competencia; su progresión YA está en progresion_basicos
     *  de /analisis. 0 = accesorio, que es el caso para el que existe este endpoint. */
    rastrea_e1rm: 0 | 1;
  };
  n_sesiones: number;
  /** Orden ASCENDENTE por fecha (la más vieja primero): se lee como una curva.
   *  Vacío = el ejercicio existe pero no se entrenó DENTRO DE LA VENTANA (no
   *  necesariamente "nunca") — subí ?dias para descartar lo segundo. */
  sesiones: ProgresionEjercicioSesion[];
}

// === Coach (dias_programados, bloque de /analisis) ===
export interface DiaProgramado {
  mesociclo_id: number | null;
  mesociclo_nombre: string | null;
  semana: number;
  dia: number;
  titulo: string | null;
  tipo: string | null;
  fecha: string | null; // null = programado, nunca empezado
  series_programadas: number;
  series_completadas: number;
}

// === Coach (docs) ===
// GET /coach/docs — la doc operativa del coach, servida desde el repo para que
// no pueda desincronizarse del código que describe.
export interface CoachDocsEndpoint {
  metodo: string;
  ruta: string;
}

export interface CoachDocsAnalisisBloque {
  bloque: string;
  opt_in: boolean;
}

export interface CoachDocsGenerado {
  endpoints: CoachDocsEndpoint[];
  analisis_bloques: CoachDocsAnalisisBloque[];
  version_deploy: string;
}

export interface CoachDocsSeccion {
  id: string;
  titulo: string;
  markdown: string;
}

export interface CoachDocsResponse {
  generado: CoachDocsGenerado;
  secciones: CoachDocsSeccion[];
}

// === Pasos diarios: total de una fecha según Apple Health, los manda un atajo de iOS ===
// Una fila por fecha; un envío nuevo para la misma fecha la corrige.
export interface PasosDiarios {
  id: number;
  fecha: string; // YYYY-MM-DD del día que terminó (no el del envío)
  pasos: number; // entero ≥ 0
  creado_en: string;
  actualizado_en: string;
}

// PUT /api/pasos
export interface UpsertPasosDiariosInput {
  fecha: string;
  pasos: number;
}

// Fila del bloque `pasos_diarios` de GET /coach/analisis (solo fechas que llegaron).
export type PasosDiariosAnalisis = Pick<PasosDiarios, "fecha" | "pasos">;
