import Database from "better-sqlite3";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { vi } from "vitest";
import { V_PROGRAM_SETS_E1RM_SQL } from "../e1rm-sql.js";
import { INDICES_SQL } from "../indices-sql.js";

// DB en memoria compartida por todos los tests del mismo archivo.
export function createTestDb() {
  const db = new Database(":memory:");
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL UNIQUE,
      categoria TEXT NOT NULL,
      patron_id INTEGER REFERENCES patrones(id),
      ejercicio_padre_id INTEGER REFERENCES exercises(id),
      tipo_variante TEXT,
      transferencia REAL,
      proposito TEXT,
      implemento TEXT,
      barra_kg REAL,
      angulo_grados INTEGER,
      agarre TEXT,
      postura TEXT,
      unilateral INTEGER,
      mecanica TEXT,
      fuerza TEXT,
      sesgo_longitud TEXT,
      perfil_resistencia TEXT,
      cadena TEXT,
      carga_axial INTEGER,
      costo_fatiga INTEGER,
      demanda_estabilidad INTEGER,
      demanda_tecnica INTEGER,
      rastrea_e1rm INTEGER,
      es_competitivo INTEGER,
      notas_tecnicas TEXT,
      contraindicaciones TEXT,
      cues TEXT
    );
    CREATE TABLE IF NOT EXISTS musculos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL UNIQUE,
      nombre_en TEXT,
      grupo TEXT NOT NULL,
      region TEXT,
      biarticular INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS patrones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL UNIQUE,
      plano TEXT,
      descripcion TEXT
    );
    CREATE TABLE IF NOT EXISTS ejercicio_musculos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      musculo_id INTEGER NOT NULL REFERENCES musculos(id) ON DELETE CASCADE,
      rol TEXT NOT NULL,
      orden INTEGER NOT NULL,
      fraccion_volumen REAL NOT NULL DEFAULT 1.0,
      UNIQUE (exercise_id, musculo_id)
    );
    CREATE TABLE IF NOT EXISTS registro_corporal (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha TEXT UNIQUE NOT NULL,
      peso_kg REAL NOT NULL CHECK (peso_kg > 0),
      brazo_cm REAL CHECK (brazo_cm IS NULL OR brazo_cm > 0),
      pierna_cm REAL CHECK (pierna_cm IS NULL OR pierna_cm > 0),
      abdomen_cm REAL CHECK (abdomen_cm IS NULL OR abdomen_cm > 0),
      notas TEXT,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS mesociclos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      objetivo TEXT,
      notas TEXT,
      fecha_inicio TEXT,
      fecha_fin TEXT,
      orden INTEGER NOT NULL DEFAULT 0,
      fecha_creada TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS program_weeks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      semana INTEGER NOT NULL,
      nombre TEXT,
      bloque TEXT,
      notas TEXT,
      fecha_creada TEXT NOT NULL,
      activa INTEGER NOT NULL DEFAULT 1,
      mesociclo_id INTEGER REFERENCES mesociclos(id) ON DELETE SET NULL,
      objetivo_kcal INTEGER,
      objetivo_proteina_g INTEGER,
      objetivo_carbohidratos_g INTEGER,
      objetivo_grasas_g INTEGER,
      nota_nutricional TEXT,
      objetivos_pautados_en TEXT,
      UNIQUE (mesociclo_id, semana)
    );
    CREATE TABLE IF NOT EXISTS program_days (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      week_id INTEGER NOT NULL REFERENCES program_weeks(id) ON DELETE CASCADE,
      dia INTEGER NOT NULL,
      tipo TEXT,
      titulo TEXT,
      warmup TEXT,
      notas TEXT,
      notas_atleta TEXT,
      fecha TEXT,
      hora_inicio TEXT,
      hora_fin TEXT,
      orden INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS program_exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day_id INTEGER NOT NULL REFERENCES program_days(id) ON DELETE CASCADE,
      exercise_id INTEGER REFERENCES exercises(id),
      nombre_libre TEXT,
      seccion TEXT NOT NULL DEFAULT 'accesorio',
      reps_text TEXT,
      carga_text TEXT,
      rpe_text TEXT,
      notas TEXT,
      orden INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS program_sets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      program_exercise_id INTEGER NOT NULL REFERENCES program_exercises(id) ON DELETE CASCADE,
      n_serie INTEGER NOT NULL,
      target_reps INTEGER,
      target_rpe REAL,
      target_peso REAL,
      real_peso REAL,
      real_reps INTEGER,
      real_rpe REAL,
      hecha INTEGER NOT NULL DEFAULT 0,
      notas TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (
      clave TEXT PRIMARY KEY,
      valor TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS trac (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha TEXT UNIQUE NOT NULL,
      fatiga_pierna INTEGER CHECK (fatiga_pierna IS NULL OR fatiga_pierna BETWEEN 1 AND 5),
      fatiga_empuje INTEGER CHECK (fatiga_empuje IS NULL OR fatiga_empuje BETWEEN 1 AND 5),
      fatiga_traccion INTEGER CHECK (fatiga_traccion IS NULL OR fatiga_traccion BETWEEN 1 AND 5),
      sueno INTEGER CHECK (sueno IS NULL OR sueno BETWEEN 1 AND 5),
      recuperacion INTEGER CHECK (recuperacion IS NULL OR recuperacion BETWEEN 1 AND 5),
      motivacion INTEGER CHECK (motivacion IS NULL OR motivacion BETWEEN 1 AND 5),
      tecnica INTEGER CHECK (tecnica IS NULL OR tecnica BETWEEN 1 AND 5),
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS ingesta_diaria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha TEXT UNIQUE NOT NULL,
      kcal INTEGER NOT NULL CHECK (kcal >= 0),
      proteina_g INTEGER NOT NULL CHECK (proteina_g >= 0),
      carbohidratos_g INTEGER NOT NULL CHECK (carbohidratos_g >= 0),
      grasas_g INTEGER NOT NULL CHECK (grasas_g >= 0),
      comentario TEXT,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS pasos_diarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha TEXT UNIQUE NOT NULL,
      pasos INTEGER NOT NULL CHECK (pasos >= 0),
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE VIEW IF NOT EXISTS v_volumen_por_musculo AS
      SELECT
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
      WHERE em.fraccion_volumen > 0
      GROUP BY pw.id, m.id
      ORDER BY semana_creada, week_id, m.grupo, m.nombre;
  `);
  db.exec(INDICES_SQL);
  // Misma vista que producción (db.ts): el DDL es compartido para que los tests no
  // validen una fórmula de e1RM que producción ya no usa.
  db.exec(V_PROGRAM_SETS_E1RM_SQL);

  // Ejercicios básicos mínimos para los tests
  db.prepare("INSERT INTO exercises (nombre, categoria, rastrea_e1rm) VALUES (?, ?, ?)").run(
    "Mid/High Bar Back Squat", "Básico", 1
  );
  db.prepare("INSERT INTO exercises (nombre, categoria, rastrea_e1rm) VALUES (?, ?, ?)").run(
    "Flat Bench Press (barra)", "Básico", 1
  );
  db.prepare("INSERT INTO exercises (nombre, categoria, rastrea_e1rm) VALUES (?, ?, ?)").run(
    "Conventional Deadlift", "Básico", 1
  );

  // Auth settings mínimos para pasar requireAuth via X-Coach-Key
  db.prepare("INSERT INTO settings (clave, valor) VALUES (?, ?)").run(
    "coach_api_key", "test-coach-key"
  );
  db.prepare("INSERT INTO settings (clave, valor) VALUES (?, ?)").run(
    "auth_session_secret", "test-secret-32-bytes-long-enough!!"
  );

  return db;
}

export type TestDb = ReturnType<typeof createTestDb>;

// Mismo cálculo que server/src/index.ts: método+ruta reales de un router,
// leídos de su .stack (no es API pública de Express, de ahí el `any`).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rutasDelRouter(prefijo: string, router: any): Array<{ metodo: string; ruta: string }> {
  const rutas: Array<{ metodo: string; ruta: string }> = [];
  for (const capa of router.stack ?? []) {
    if (!capa.route) continue;
    const ruta = prefijo + capa.route.path;
    const metodos = Object.keys(capa.route.methods).filter((m) => capa.route.methods[m]);
    for (const metodo of metodos) rutas.push({ metodo: metodo.toUpperCase(), ruta });
  }
  return rutas;
}

// Monta la app Express con la DB inyectada. Llama a esto DESPUÉS de vi.mock("../db.js").
export async function createTestApp(db: TestDb) {
  // Importar los routers después de que vi.mock haya reemplazado db.
  const { programRouter } = await import("../routes/program.js");
  const { statsRouter } = await import("../routes/stats.js");
  const { coachRouter, setEndpointsCoach } = await import("../routes/coach.js");
  const { exercisesRouter } = await import("../routes/exercises.js");
  const { tracRouter } = await import("../routes/trac.js");
  const { ingestaRouter } = await import("../routes/ingesta.js");
  const { cuerpoRouter } = await import("../routes/cuerpo.js");
  const { nutricionRouter } = await import("../routes/nutricion.js");
  const { mesociclosRouter } = await import("../routes/mesociclos.js");
  const { catalogoRouter } = await import("../routes/catalogo.js");
  const { pasosRouter } = await import("../routes/pasos.js");

  const app = express();
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json());
  app.use(cookieParser());

  // Auth simplificado para tests: acepta el header X-Coach-Key contra la DB de test.
  app.use("/api", (req, res, next) => {
    const key = req.headers["x-coach-key"];
    const stored = (db.prepare("SELECT valor FROM settings WHERE clave = 'coach_api_key'").get() as { valor: string } | undefined)?.valor;
    if (key === stored) return next();
    res.status(401).json({ error: "no autenticado" });
  });

  app.use("/api/program", programRouter);
  app.use("/api/stats", statsRouter);
  app.use("/api/coach", coachRouter);
  app.use("/api/exercises", exercisesRouter);
  app.use("/api/trac", tracRouter);
  app.use("/api/ingesta", ingestaRouter);
  app.use("/api/cuerpo", cuerpoRouter);
  app.use("/api/nutricion", nutricionRouter);
  app.use("/api/pasos", pasosRouter);
  app.use("/api/mesociclos", mesociclosRouter);
  app.use("/api", catalogoRouter);

  // Igual que index.ts: se inyecta después de montar todo, para que GET
  // /api/coach/docs devuelva rutas reales también en tests.
  setEndpointsCoach(
    [
      ...rutasDelRouter("/api/exercises", exercisesRouter),
      ...rutasDelRouter("/api/program", programRouter),
      ...rutasDelRouter("/api/mesociclos", mesociclosRouter),
      ...rutasDelRouter("/api/coach", coachRouter),
      ...rutasDelRouter("/api/ingesta", ingestaRouter),
      ...rutasDelRouter("/api/cuerpo", cuerpoRouter),
      ...rutasDelRouter("/api/nutricion", nutricionRouter),
      ...rutasDelRouter("/api/pasos", pasosRouter),
      ...rutasDelRouter("/api", catalogoRouter),
    ].sort((a, b) => a.ruta.localeCompare(b.ruta) || a.metodo.localeCompare(b.metodo))
  );

  return app;
}

// Fecha/hora local de hoy a una hora fija, para controlar "ahora" con
// vi.useFakeTimers({ toFake: ["Date"] }) + vi.setSystemTime(...).
export function hoyALas(hh: number, mm: number): Date {
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  return d;
}
