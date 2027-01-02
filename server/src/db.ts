import Database from "better-sqlite3";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { seedEnciclopedia } from "./seed/index.js";
import { V_PROGRAM_SETS_E1RM_SQL } from "./e1rm-sql.js";
import { INDICES_SQL } from "./indices-sql.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
// coach.db: por defecto en la raíz de mi-coach/ (dos niveles arriba de server/src).
// En producción (CT) se sobreescribe con COACH_DB_PATH apuntando al volumen persistente.
const DB_PATH = process.env.COACH_DB_PATH
  ? resolve(process.env.COACH_DB_PATH)
  : resolve(__dirname, "..", "..", "coach.db");

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// --- Migraciones (idempotentes) ---
function migrate(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS exercises (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre    TEXT NOT NULL UNIQUE,
      categoria TEXT NOT NULL
    );

    -- Catálogo canónico de músculos (sección "enciclopedia de ejercicios", ver
    -- docs/adr/0001). region permite hipertrofia regional (ej. "porción larga" del
    -- tríceps); biarticular marca los músculos cuya longitud depende de dos
    -- articulaciones, necesario para razonar sobre exercises.sesgo_longitud.
    CREATE TABLE IF NOT EXISTS musculos (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre      TEXT NOT NULL UNIQUE,
      nombre_en   TEXT,
      grupo       TEXT NOT NULL,          -- pecho | espalda | hombro | brazo | pierna | core
      region      TEXT,                   -- subdivisión anatómica opcional
      biarticular INTEGER NOT NULL DEFAULT 0
    );

    -- Catálogo de patrones de movimiento (sentadilla, bisagra de cadera, empuje
    -- horizontal...). Habilita sustituciones ("dame otro empuje horizontal") y
    -- balance empuje/tracción, que con categoria en texto libre eran imposibles.
    CREATE TABLE IF NOT EXISTS patrones (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre      TEXT NOT NULL UNIQUE,
      plano       TEXT,                   -- sagital | frontal | transversal
      descripcion TEXT
    );

    -- Tabla puente ejercicio↔músculo: "todos los músculos de mayor a menor grado"
    -- (ver ADR). Cada VARIANTE lleva su propia grilla, no la hereda del padre: el
    -- press inclinado a 30° y a 60° pueden tener distinto músculo en orden=1.
    CREATE TABLE IF NOT EXISTS ejercicio_musculos (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      exercise_id      INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      musculo_id       INTEGER NOT NULL REFERENCES musculos(id) ON DELETE CASCADE,
      rol              TEXT NOT NULL,      -- agonista | sinergista | estabilizador
      orden            INTEGER NOT NULL,   -- 1 = mayor contribución (ordinal, no % EMG)
      fraccion_volumen REAL NOT NULL DEFAULT 1.0,  -- 1.0 | 0.5 | 0.25 | 0 — series fraccionadas
      UNIQUE (exercise_id, musculo_id)
    );

    -- Registro corporal: peso (obligatorio) y Perímetros en cm (opcionales, ver Protocolo de
    -- medición en GLOSSARY.md) de una fecha. Una fila por fecha (upsert). Reemplaza a la
    -- tabla bodyweight, que mezclaba peso con campos de nutrición (ver migrarBodyweight()).
    CREATE TABLE IF NOT EXISTS registro_corporal (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha          TEXT UNIQUE NOT NULL,
      peso_kg        REAL NOT NULL CHECK (peso_kg > 0),
      brazo_cm       REAL CHECK (brazo_cm IS NULL OR brazo_cm > 0),
      pierna_cm      REAL CHECK (pierna_cm IS NULL OR pierna_cm > 0),
      abdomen_cm     REAL CHECK (abdomen_cm IS NULL OR abdomen_cm > 0),
      notas          TEXT,
      creado_en      TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Mesociclo: agrupador de semanas (ej. "Acumulación octubre", "Fuerza pre-test").
    -- Cada semana pertenece a un mesociclo (o ninguno); el número de semana se reinicia
    -- por mesociclo, ver UNIQUE(mesociclo_id, semana) en program_weeks.
    CREATE TABLE IF NOT EXISTS mesociclos (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre       TEXT NOT NULL,
      objetivo     TEXT,
      notas        TEXT,
      fecha_inicio TEXT,
      fecha_fin    TEXT,
      orden        INTEGER NOT NULL DEFAULT 0,
      fecha_creada TEXT NOT NULL
    );

    -- === Programa estructurado (semana → día → ejercicio → serie) ===
    -- Reemplaza el .md plano: el coach escribe aquí y el atleta completa los reales.
    CREATE TABLE IF NOT EXISTS program_weeks (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      semana       INTEGER NOT NULL UNIQUE,
      nombre       TEXT,              -- p.ej. "Acumulación (reentrada)"
      bloque       TEXT,              -- p.ej. "Acumulación · Semana 1 de 6-8"
      notas        TEXT,             -- notas generales del coach (markdown corto)
      fecha_creada TEXT NOT NULL,
      activa       INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS program_days (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      week_id     INTEGER NOT NULL REFERENCES program_weeks(id) ON DELETE CASCADE,
      dia         INTEGER NOT NULL,         -- 1..N
      tipo        TEXT,                     -- etiqueta libre y opcional (ej. "Piernas", "A", null)
      titulo      TEXT,                     -- "Squat + Bench"
      warmup      TEXT,
      fecha       TEXT,                     -- YYYY-MM-DD; se autosetea al completar la primera serie
      orden       INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS program_exercises (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      day_id      INTEGER NOT NULL REFERENCES program_days(id) ON DELETE CASCADE,
      exercise_id INTEGER REFERENCES exercises(id),
      nombre_libre TEXT,                    -- si el ejercicio es "a elección" sin id fijo
      seccion     TEXT NOT NULL DEFAULT 'accesorio', -- main | accesorio | core
      reps_text   TEXT,                     -- "6-8", "3×5"
      carga_text  TEXT,                     -- "~75 kg", "—"
      rpe_text    TEXT,                     -- "7", "7-8"
      notas       TEXT,
      orden       INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS program_sets (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      program_exercise_id INTEGER NOT NULL REFERENCES program_exercises(id) ON DELETE CASCADE,
      n_serie             INTEGER NOT NULL,
      -- objetivo (lo pone el coach):
      target_reps         INTEGER,
      target_rpe          REAL,
      target_peso         REAL,           -- carga objetivo de esta serie (kg); NULL = usar carga_text del ejercicio
      -- real (lo completa el atleta):
      real_peso           REAL,
      real_reps           INTEGER,
      real_rpe            REAL,
      hecha               INTEGER NOT NULL DEFAULT 0,
      notas               TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      clave TEXT PRIMARY KEY,
      valor TEXT NOT NULL
    );

    -- Trac: tracker diario de bienestar/recuperación, independiente de sessions/program_days
    -- (se puede cargar entrene o no el atleta). Una fila por fecha (upsert por fecha).
    CREATE TABLE IF NOT EXISTS trac (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha                 TEXT UNIQUE NOT NULL,
      fatiga_pierna         INTEGER CHECK (fatiga_pierna IS NULL OR fatiga_pierna BETWEEN 1 AND 5),
      fatiga_empuje         INTEGER CHECK (fatiga_empuje IS NULL OR fatiga_empuje BETWEEN 1 AND 5),
      fatiga_traccion       INTEGER CHECK (fatiga_traccion IS NULL OR fatiga_traccion BETWEEN 1 AND 5),
      sueno                 INTEGER CHECK (sueno IS NULL OR sueno BETWEEN 1 AND 5),
      recuperacion          INTEGER CHECK (recuperacion IS NULL OR recuperacion BETWEEN 1 AND 5),
      motivacion            INTEGER CHECK (motivacion IS NULL OR motivacion BETWEEN 1 AND 5),
      tecnica               INTEGER CHECK (tecnica IS NULL OR tecnica BETWEEN 1 AND 5),
      creado_en             TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en        TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Ingesta diaria: lo que el atleta comió en una fecha (totales de MyFitnessPal), cargado
    -- al cerrar el día. Una fila por fecha (upsert). Los cuatro valores son obligatorios:
    -- una fecha sin fila es "no cargado", nunca "0 kcal".
    CREATE TABLE IF NOT EXISTS ingesta_diaria (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha           TEXT UNIQUE NOT NULL,
      kcal            INTEGER NOT NULL CHECK (kcal >= 0),
      proteina_g      INTEGER NOT NULL CHECK (proteina_g >= 0),
      carbohidratos_g INTEGER NOT NULL CHECK (carbohidratos_g >= 0),
      grasas_g        INTEGER NOT NULL CHECK (grasas_g >= 0),
      comentario      TEXT,
      creado_en       TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Pasos diarios: total de pasos de una fecha calendario según Apple Health, enviado
    -- por un atajo de iOS al empezar el día siguiente. Una fila por fecha (upsert): un
    -- envío nuevo la corrige. Una fecha sin fila es "no llegó", nunca "0 pasos".
    CREATE TABLE IF NOT EXISTS pasos_diarios (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha           TEXT UNIQUE NOT NULL,
      pasos           INTEGER NOT NULL CHECK (pasos >= 0),
      creado_en       TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en  TEXT NOT NULL DEFAULT (datetime('now'))
    );

  `);

  // Columnas nuevas en tablas ya desplegadas (idempotente: ignorar si ya existen).
  // No incluye fecha_real/fecha_plan/session_id: esas solo existieron en la forma vieja de
  // program_days (pre-rename a "fecha"); las DBs que las tenían ya las agregaron en su día,
  // y una DB nueva nace directo con "fecha" vía el CREATE TABLE de arriba — no hay que
  // reintroducirlas nunca.
  for (const col of [
    "ALTER TABLE program_days ADD COLUMN hora_inicio TEXT",
    "ALTER TABLE program_days ADD COLUMN hora_fin TEXT",
    "ALTER TABLE program_days ADD COLUMN notas TEXT",
    "ALTER TABLE program_sets ADD COLUMN target_peso REAL",
    "ALTER TABLE program_weeks ADD COLUMN mesociclo_id INTEGER REFERENCES mesociclos(id) ON DELETE SET NULL",
    // Enciclopedia de ejercicios (ver docs/adr/0001). Todas nullable: se pueblan en
    // la fase 2 (curación de datos), no acá. Identidad de la variante:
    "ALTER TABLE exercises ADD COLUMN patron_id INTEGER REFERENCES patrones(id)",
    "ALTER TABLE exercises ADD COLUMN ejercicio_padre_id INTEGER REFERENCES exercises(id)",
    "ALTER TABLE exercises ADD COLUMN tipo_variante TEXT",
    "ALTER TABLE exercises ADD COLUMN transferencia REAL",
    "ALTER TABLE exercises ADD COLUMN proposito TEXT",
    "ALTER TABLE exercises ADD COLUMN implemento TEXT",
    // Peso de la barra vacía: solo en barra recta. NULL = no mostrar discos por lado.
    "ALTER TABLE exercises ADD COLUMN barra_kg REAL",
    "ALTER TABLE exercises ADD COLUMN angulo_grados INTEGER",
    "ALTER TABLE exercises ADD COLUMN agarre TEXT",
    "ALTER TABLE exercises ADD COLUMN postura TEXT",
    "ALTER TABLE exercises ADD COLUMN unilateral INTEGER",
    // Biomecánica:
    "ALTER TABLE exercises ADD COLUMN mecanica TEXT",
    "ALTER TABLE exercises ADD COLUMN fuerza TEXT",
    "ALTER TABLE exercises ADD COLUMN sesgo_longitud TEXT",
    "ALTER TABLE exercises ADD COLUMN perfil_resistencia TEXT",
    "ALTER TABLE exercises ADD COLUMN cadena TEXT",
    "ALTER TABLE exercises ADD COLUMN carga_axial INTEGER",
    // Costo — heurístico declarado, no medición (ver ADR):
    "ALTER TABLE exercises ADD COLUMN costo_fatiga INTEGER",
    "ALTER TABLE exercises ADD COLUMN demanda_estabilidad INTEGER",
    "ALTER TABLE exercises ADD COLUMN demanda_tecnica INTEGER",
    // Tracking y texto:
    "ALTER TABLE exercises ADD COLUMN rastrea_e1rm INTEGER",
    "ALTER TABLE exercises ADD COLUMN es_competitivo INTEGER",
    "ALTER TABLE exercises ADD COLUMN notas_tecnicas TEXT",
    "ALTER TABLE exercises ADD COLUMN contraindicaciones TEXT",
    "ALTER TABLE exercises ADD COLUMN cues TEXT",
  ]) {
    try { db.exec(col); } catch { /* columna ya existe */ }
  }

  // Trac: descanso_alimentacion → sueno (issue #18). Mismo valor 1–5, significado nuevo
  // desde noviembre de 2026: solo sueño (la comida pasó a la Ingesta diaria). Idempotente.
  renameDescansoASueno();

  // bodyweight → registro_corporal (issue #21). Debe correr después del CREATE TABLE de
  // registro_corporal de arriba. Idempotente: solo corre si bodyweight sigue existiendo.
  migrarBodyweight();

  // es_basico duplicaba rastrea_e1rm (verificado en producción: 0 divergencias en
  // 148 ejercicios, issue #11). Idempotente: solo corre si la columna sigue presente.
  dropEsBasico();

  // tipo A/B → texto libre opcional en program_days. SQLite no soporta ALTER COLUMN/DROP
  // CONSTRAINT, así que hay que recrear la tabla para sacar el CHECK viejo. Idempotente: solo
  // corre si el CHECK sigue presente en el DDL guardado.
  dropTipoCheckProgramDays();

  // semana única global → única por mesociclo (mesociclo_id, semana). Requiere recrear
  // la tabla porque el UNIQUE viejo está en la definición de columna. Idempotente: solo
  // corre si el UNIQUE global sigue presente en el DDL guardado.
  migrateSemanaUnique();

  // Días registrados (session_id no nulo) cuya fecha_real/fecha_plan quedaron NULL porque el
  // volcado (POST /days/:id/complete) resolvía la fecha con new Date() sin escribirla nunca en
  // program_days. Esa fecha solo existe en sessions.fecha — rescatarla antes de perderla.
  // Idempotente (WHERE fecha_real IS NULL) y no pisa fecha_real si ya tiene un valor propio.
  // Debe correr ANTES de dropSessionsYSets(), que borra sessions.
  backfillFechaRealDesdeSessions();

  // fecha_real/fecha_plan/session_id → fecha (renombrado, fecha_plan eliminado por no usarse
  // nunca, session_id eliminado junto con sessions). El atleta ya no "registra" el día: la
  // fecha se autosetea sola al completar la primera serie (PATCH /program/sets/:id).
  // Idempotente: solo corre si program_days todavía tiene la columna vieja fecha_real.
  migrateFechaRealAFecha();

  // sessions/sets eran una copia derivada de program_sets, poblada solo al apretar el botón
  // "Registrar día" (eliminado). Cero datos únicos tras el backfill de arriba — ver CLAUDE.md.
  // Debe correr DESPUÉS de backfillFechaRealDesdeSessions() y migrateFechaRealAFecha().
  dropSessionsYSets();

  // Columnas agregadas DESPUÉS de los recreates de program_days de arriba
  // (dropTipoCheckProgramDays/migrateFechaRealAFecha copian con INSERT..SELECT posicional: si
  // esta columna existiera antes de que corran, la aridad no coincide y el arranque falla).
  // notas_atleta: canal del atleta (editable), separado de notas (canal del coach, read-only
  // para el atleta). Ver CLAUDE.md.
  // Objetivo nutricional (ADR 0003): vive en la Semana de programa, junto con la fecha en
  // que el coach lo pautó. Van acá y no arriba porque migrateSemanaUnique() recrea
  // program_weeks con una lista de columnas fija y las perdería.
  for (const col of [
    "ALTER TABLE program_days ADD COLUMN notas_atleta TEXT",
    "ALTER TABLE program_weeks ADD COLUMN objetivo_kcal INTEGER",
    "ALTER TABLE program_weeks ADD COLUMN objetivo_proteina_g INTEGER",
    "ALTER TABLE program_weeks ADD COLUMN objetivo_carbohidratos_g INTEGER",
    "ALTER TABLE program_weeks ADD COLUMN objetivo_grasas_g INTEGER",
    "ALTER TABLE program_weeks ADD COLUMN nota_nutricional TEXT",
    "ALTER TABLE program_weeks ADD COLUMN objetivos_pautados_en TEXT",
  ]) {
    try { db.exec(col); } catch { /* columna ya existe */ }
  }

  // Van después de los recreates de arriba: al recrear una tabla se pierden sus índices.
  db.exec(INDICES_SQL);

  // v_sets_e1rm leía de sets (eliminada arriba); quedaba huérfana en DBs ya desplegadas porque
  // el CREATE VIEW viejo salió del DDL sin un DROP explícito que la limpiara.
  db.exec("DROP VIEW IF EXISTS v_sets_e1rm");

  // rm_squat/rm_bench/rm_deadlift eran los "1RM iniciales" del bootstrap. Ya no se usan: el
  // e1RM sale siempre de v_program_sets_e1rm (histórico + actual). Idempotente (un DELETE sin
  // match es no-op). No toca las claves de auth (coach_api_key, auth_*).
  db.exec("DELETE FROM settings WHERE clave IN ('rm_squat','rm_bench','rm_deadlift')");

  // v_program_sets_e1rm se dropea y recrea en cada arranque: CREATE VIEW IF NOT EXISTS no
  // actualiza una vista ya existente, y una vista no guarda datos, así que recrearla
  // recalcula el e1RM de TODO el historial con el método vigente (idempotente). Así
  // entraron la columna rir y, después, el e1RM con RPE + tabla RTS y e1rm_confianza
  // (issue #14, ADR 0002). El DDL vive en e1rm-sql.ts, compartido con los tests.
  db.exec("DROP VIEW IF EXISTS v_program_sets_e1rm");
  db.exec(V_PROGRAM_SETS_E1RM_SQL);

  // Volumen semanal fraccionado por músculo (reemplaza a volumen_por_categoria del
  // coach.ts, que agrupaba por implemento/región mezclados — ver ADR). Una serie de
  // remo no es "una serie de espalda": aporta 1.0 a dorsal ancho y 0.5 a bíceps.
  // Devuelve 0 filas hasta que ejercicio_musculos esté poblada (fase 2).
  //
  // Distingue programado de completado (issue #7): cada fila de program_sets existe
  // porque fue prescrita, así que contarlas todas = programado, y filtrar hecha=1 =
  // completado. Agrupa por semana de PROGRAMA (pw.id), no por semana ISO: las semanas
  // duran 8-9 días corridos, no 7, así que la ISO mezcla dos semanas de programa
  // distintas la mayoría de las veces. pw.id (no semana_programa) porque la numeración
  // se reinicia por mesociclo (UNIQUE(mesociclo_id, semana)) — agrupar por el número
  // colapsaría la semana 1 de un mesociclo con la semana 1 de otro.
  db.exec("DROP VIEW IF EXISTS v_volumen_por_musculo");
  db.exec(`
    CREATE VIEW v_volumen_por_musculo AS
      SELECT
        -- La ISO es atributo de la SEMANA, no del grupo (semana, músculo): con MIN()
        -- sobre el grupo, un músculo que solo aparece en los días sin fecha de una
        -- semana ya entrenada daría ISO NULL mientras el resto de esa misma semana da
        -- '2026-24' — dos ISO para la misma semana de programa. NULL acá significa
        -- "semana entera sin entrenar todavía".
        (SELECT MIN(strftime('%Y-%W', pd2.fecha))
           FROM program_days pd2
          WHERE pd2.week_id = pw.id AND pd2.fecha IS NOT NULL) AS semana,
        pw.semana        AS semana_programa,
        pw.mesociclo_id  AS mesociclo_id,
        pw.id            AS week_id,
        pw.fecha_creada  AS semana_creada,
        m.id             AS musculo_id,
        m.nombre         AS musculo,
        m.grupo          AS grupo,
        ROUND(SUM(em.fraccion_volumen), 2) AS series_programadas,
        ROUND(SUM(CASE WHEN ps.hecha = 1 THEN em.fraccion_volumen ELSE 0 END), 2) AS series_completadas
      FROM program_sets ps
      JOIN program_exercises pe  ON pe.id = ps.program_exercise_id
      JOIN program_days pd       ON pd.id = pe.day_id
      JOIN program_weeks pw      ON pw.id = pd.week_id
      JOIN ejercicio_musculos em ON em.exercise_id = pe.exercise_id
      JOIN musculos m            ON m.id = em.musculo_id
      -- Sin filtro por pd.fecha: un día programado y nunca entrenado es justo lo que
      -- hay que mostrar (mismo criterio que dias_programados en coach.ts).
      -- Los estabilizadores tienen fraccion_volumen = 0: sin este filtro
      -- aparecerían como filas en 0 inflando el payload del coach sin aportar.
      WHERE em.fraccion_volumen > 0
      GROUP BY pw.id, m.id
      -- Por semana_creada (NOT NULL) y no por la ISO: en SQLite NULL ordena primero
      -- en ASC, así que una semana programada-no-entrenada saldría arriba de todo.
      ORDER BY semana_creada, week_id, m.grupo, m.nombre;
  `);
}

function renameDescansoASueno(): void {
  const cols = db.prepare("PRAGMA table_info(trac)").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "descanso_alimentacion")) return;
  // RENAME COLUMN (SQLite ≥ 3.25) conserva los valores y reescribe el CHECK de la columna.
  db.exec("ALTER TABLE trac RENAME COLUMN descanso_alimentacion TO sueno");
}

// Copia peso y notas de cada fecha (si una fecha estaba repetida, gana la carga más reciente:
// mayor id) y dropea bodyweight. Las columnas kcal_objetivo/proteina_g/hambre/digestion
// desaparecen (la nutrición vive ahora en ingesta_diaria), y las filas que las tenían cargadas
// se descartan enteras: la única de producción (2026-06-14, digestion = '10') era de prueba
// (issue #21).
function migrarBodyweight(): void {
  const existe = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='bodyweight'").get();
  if (!existe) return;
  db.transaction(() => {
    db.exec(`
      INSERT OR IGNORE INTO registro_corporal (fecha, peso_kg, notas)
      SELECT b.fecha, b.peso_kg, b.notas
        FROM bodyweight b
       WHERE b.id = (SELECT MAX(b2.id) FROM bodyweight b2 WHERE b2.fecha = b.fecha)
         AND b.peso_kg > 0
         AND b.kcal_objetivo IS NULL AND b.proteina_g IS NULL
         AND b.hambre IS NULL AND b.digestion IS NULL;
      DROP TABLE bodyweight;
    `);
  })();
}

function dropEsBasico(): void {
  const cols = db.prepare("PRAGMA table_info(exercises)").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "es_basico")) return; // ya migrada

  db.exec("ALTER TABLE exercises DROP COLUMN es_basico");
}

function backfillFechaRealDesdeSessions(): void {
  const tableExists = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sessions'")
    .get();
  if (!tableExists) return; // ya migrado a la nueva forma sin sessions

  const cols = db.prepare("PRAGMA table_info(program_days)").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "fecha_real")) return; // ya renombrada a fecha

  db.exec(`
    UPDATE program_days
       SET fecha_real = (SELECT s.fecha FROM sessions s WHERE s.id = program_days.session_id)
     WHERE fecha_real IS NULL
       AND session_id IS NOT NULL;
  `);
}

function migrateFechaRealAFecha(): void {
  const cols = db.prepare("PRAGMA table_info(program_days)").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "fecha_real")) return; // ya migrado

  db.pragma("foreign_keys = OFF");
  const tx = db.transaction(() => {
    db.exec(`
      CREATE TABLE program_days_new (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        week_id     INTEGER NOT NULL REFERENCES program_weeks(id) ON DELETE CASCADE,
        dia         INTEGER NOT NULL,
        tipo        TEXT,
        titulo      TEXT,
        warmup      TEXT,
        notas       TEXT,
        fecha       TEXT,
        hora_inicio TEXT,
        hora_fin    TEXT,
        orden       INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO program_days_new (id, week_id, dia, tipo, titulo, warmup, notas, fecha, hora_inicio, hora_fin, orden)
        SELECT id, week_id, dia, tipo, titulo, warmup, notas, COALESCE(fecha_real, fecha_plan), hora_inicio, hora_fin, orden
        FROM program_days;
      DROP TABLE program_days;
      ALTER TABLE program_days_new RENAME TO program_days;
    `);
  });
  tx();
  db.pragma("foreign_keys = ON");
}

function dropSessionsYSets(): void {
  db.exec("DROP TABLE IF EXISTS sets");
  db.exec("DROP TABLE IF EXISTS sessions");
}

function dropTipoCheckProgramDays(): void {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='program_days'")
    .get() as { sql: string } | undefined;
  if (!row || !/CHECK\s*\(\s*tipo\s+IN/i.test(row.sql)) return; // ya migrado o no existe

  db.pragma("foreign_keys = OFF");
  const tx = db.transaction(() => {
    db.exec(`
      CREATE TABLE program_days_new (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        week_id     INTEGER NOT NULL REFERENCES program_weeks(id) ON DELETE CASCADE,
        dia         INTEGER NOT NULL,
        tipo        TEXT,
        titulo      TEXT,
        warmup      TEXT,
        notas       TEXT,
        fecha_plan  TEXT,
        fecha_real  TEXT,
        hora_inicio TEXT,
        hora_fin    TEXT,
        session_id  INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
        orden       INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO program_days_new SELECT id, week_id, dia, tipo, titulo, warmup, notas, fecha_plan, fecha_real, hora_inicio, hora_fin, session_id, orden FROM program_days;
      DROP TABLE program_days;
      ALTER TABLE program_days_new RENAME TO program_days;
    `);
  });
  tx();
  db.pragma("foreign_keys = ON");
}

function migrateSemanaUnique(): void {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='program_weeks'")
    .get() as { sql: string } | undefined;
  // Guard de idempotencia: si ya no tiene UNIQUE en la columna semana, salir.
  if (!row || !/semana\s+INTEGER\s+NOT\s+NULL\s+UNIQUE/i.test(row.sql)) return;

  db.pragma("foreign_keys = OFF");
  const tx = db.transaction(() => {
    db.exec(`
      CREATE TABLE program_weeks_new (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        semana       INTEGER NOT NULL,
        nombre       TEXT,
        bloque       TEXT,
        notas        TEXT,
        fecha_creada TEXT NOT NULL,
        activa       INTEGER NOT NULL DEFAULT 1,
        mesociclo_id INTEGER REFERENCES mesociclos(id) ON DELETE SET NULL,
        UNIQUE (mesociclo_id, semana)
      );
      INSERT INTO program_weeks_new (id, semana, nombre, bloque, notas, fecha_creada, activa, mesociclo_id)
        SELECT id, semana, nombre, bloque, notas, fecha_creada, activa, mesociclo_id FROM program_weeks;
      DROP TABLE program_weeks;
      ALTER TABLE program_weeks_new RENAME TO program_weeks;
    `);
  });
  tx();
  db.pragma("foreign_keys = ON");
}

// El seed del catálogo de ejercicios (biomecánica + músculos) vive en
// server/src/seed/. Reemplaza al viejo EXERCISE_LIBRARY, que solo insertaba
// nombre/categoria si la tabla estaba vacía: el seed nuevo hace upsert por
// nombre, así que también completa DBs ya desplegadas sin tocar sus ids.

// === Settings (clave/valor, reusado por auth) ===
export function getSetting(clave: string): string | null {
  const row = db
    .prepare("SELECT valor FROM settings WHERE clave = ?")
    .get(clave) as { valor: string } | undefined;
  return row ? row.valor : null;
}
export function setSetting(clave: string, valor: string): void {
  db.prepare("INSERT OR REPLACE INTO settings (clave, valor) VALUES (?, ?)").run(clave, valor);
}

export function initDb(): void {
  migrate();
  seedEnciclopedia(db);
  console.log(`[db] listo en ${DB_PATH}`);
}
