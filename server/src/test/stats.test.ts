import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import { createTestDb, createTestApp, type TestDb } from "./setup.js";

const db: TestDb = createTestDb();

vi.mock("../db.js", () => ({
  get db() { return db; },
  getSetting: (k: string) => {
    const row = db.prepare("SELECT valor FROM settings WHERE clave = ?").get(k) as { valor: string } | undefined;
    return row?.valor ?? null;
  },
  setSetting: (k: string, v: string) => {
    db.prepare("INSERT OR REPLACE INTO settings (clave, valor) VALUES (?, ?)").run(k, v);
  },
}));

const AUTH = { "x-coach-key": "test-coach-key" };

function insertDay(semana: number, fecha: string): number {
  const weekId = db
    .prepare("INSERT INTO program_weeks (semana, fecha_creada, activa) VALUES (?, '2024-01-01', 1)")
    .run(semana).lastInsertRowid as number;
  return db
    .prepare("INSERT INTO program_days (week_id, dia, tipo, fecha, orden) VALUES (?, 1, 'A', ?, 0)")
    .run(weekId, fecha).lastInsertRowid as number;
}

function insertExercise(dayId: number, exerciseId: number): number {
  return db
    .prepare("INSERT INTO program_exercises (day_id, exercise_id, seccion, orden) VALUES (?, ?, 'main', 0)")
    .run(dayId, exerciseId).lastInsertRowid as number;
}

function insertSet(exId: number, nSerie: number, peso: number, reps: number, rpe: number | null = null): void {
  db.prepare(
    "INSERT INTO program_sets (program_exercise_id, n_serie, real_peso, real_reps, real_rpe, hecha) VALUES (?, ?, ?, ?, ?, 1)"
  ).run(exId, nSerie, peso, reps, rpe);
}

describe("GET /api/stats", () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;
  let benchId: number;

  beforeEach(async () => {
    db.exec("DELETE FROM program_weeks;");
    app = await createTestApp(db);
    benchId = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Flat Bench Press (barra)'").get() as { id: number }).id;
  });

  it("calcula mejor_e1rm por básico desde program_sets (no sessions/sets)", async () => {
    const dayId = insertDay(1, "2026-01-10");
    const exId = insertExercise(dayId, benchId);

    // Dos series: 75×7 @8 (9 reps proyectadas → 98,4) gana sobre 80×4 @7,5 (6,5 → 97,1):
    // la tabla RTS pondera reps proyectadas, no solo el peso.
    insertSet(exId, 1, 75, 7, 8);
    insertSet(exId, 2, 80, 4, 7.5);

    const res = await request(app).get("/api/stats").set(AUTH);
    expect(res.status).toBe(200);
    const bench_stat = res.body.basicos.find((b: { nombre: string }) => b.nombre === "Flat Bench Press (barra)");
    expect(bench_stat.mejor_e1rm).toBe(98.4);
    expect(bench_stat.mejor_fecha).toBe("2026-01-10");
    expect(bench_stat.ultima_fecha).toBe("2026-01-10");
  });

  it("básico sin series devuelve null en los 4 campos (no 0, no rm_inicial) pero la fila existe", async () => {
    const res = await request(app).get("/api/stats").set(AUTH);
    expect(res.status).toBe(200);
    const squat_stat = res.body.basicos.find((b: { nombre: string }) => b.nombre === "Mid/High Bar Back Squat");
    expect(squat_stat).toBeDefined();
    expect(squat_stat.mejor_e1rm).toBeNull();
    expect(squat_stat.mejor_fecha).toBeNull();
    expect(squat_stat.actual_e1rm).toBeNull();
    expect(squat_stat.ultima_fecha).toBeNull();
  });

  it("actual_e1rm ignora un pico viejo: el bench se estanca en un PR de hace semanas mientras las sesiones recientes rinden menos", async () => {
    const d1 = insertExercise(insertDay(1, "2026-06-29"), benchId);
    insertSet(d1, 1, 80, 4, 9); // e1rm 92.7 -> PR

    const d2 = insertExercise(insertDay(2, "2026-07-06"), benchId);
    insertSet(d2, 1, 70, 6, 8); // e1rm 89.1

    const d3 = insertExercise(insertDay(3, "2026-07-13"), benchId);
    insertSet(d3, 1, 70, 6, 8); // e1rm 89.1

    const d4 = insertExercise(insertDay(4, "2026-07-20"), benchId);
    insertSet(d4, 1, 68, 7, 8); // e1rm 89.2

    const res = await request(app).get("/api/stats").set(AUTH);
    const bench = res.body.basicos.find((b: { nombre: string }) => b.nombre === "Flat Bench Press (barra)");
    expect(bench.mejor_e1rm).toBe(92.7); // sigue siendo el PR viejo
    expect(bench.actual_e1rm).toBeLessThan(bench.mejor_e1rm); // y actual lo refleja, no lo esconde
  });

  it("el día de volumen no arrastra actual_e1rm hacia abajo: el día pesado gana dentro de la ventana", async () => {
    const pesado = insertExercise(insertDay(1, "2026-07-23"), benchId);
    insertSet(pesado, 1, 80, 4, 7.5); // e1rm 97.1

    const tecnico = insertExercise(insertDay(2, "2026-07-27"), benchId);
    insertSet(tecnico, 1, 75, 5, 7); // e1rm 95.4

    const volumen = insertExercise(insertDay(3, "2026-07-30"), benchId);
    insertSet(volumen, 1, 70, 6, 7); // e1rm 91.9 - el último entrenado, el más bajo

    const res = await request(app).get("/api/stats").set(AUTH);
    const bench = res.body.basicos.find((b: { nombre: string }) => b.nombre === "Flat Bench Press (barra)");
    expect(bench.actual_e1rm).toBe(97.1); // el día pesado, no el último
    expect(bench.ultima_fecha).toBe("2026-07-30"); // pero la fecha sí es la más reciente
  });

  it("la ventana es por sesiones, no por calendario: sesiones de hace meses igual cuentan", async () => {
    const d1 = insertExercise(insertDay(1, "2025-01-05"), benchId);
    insertSet(d1, 1, 70, 5, 8);
    const d2 = insertExercise(insertDay(2, "2025-01-12"), benchId);
    insertSet(d2, 1, 72, 5, 8);
    const d3 = insertExercise(insertDay(3, "2025-01-19"), benchId);
    insertSet(d3, 1, 75, 5, 8);

    const res = await request(app).get("/api/stats").set(AUTH);
    const bench = res.body.basicos.find((b: { nombre: string }) => b.nombre === "Flat Bench Press (barra)");
    expect(bench.actual_e1rm).not.toBeNull();
    expect(bench.actual_e1rm).toBe(92.5);
  });

  it("actual_e1rm === mejor_e1rm cuando el PR es la sesión más reciente", async () => {
    const d1 = insertExercise(insertDay(1, "2026-06-01"), benchId);
    insertSet(d1, 1, 70, 5, 8); // e1rm 86.3
    const d2 = insertExercise(insertDay(2, "2026-07-11"), benchId);
    insertSet(d2, 1, 85, 3, 8); // e1rm 98.5: nuevo PR, el más reciente

    const res = await request(app).get("/api/stats").set(AUTH);
    const bench = res.body.basicos.find((b: { nombre: string }) => b.nombre === "Flat Bench Press (barra)");
    expect(bench.actual_e1rm).toBe(bench.mejor_e1rm);
    expect(bench.mejor_fecha).toBe("2026-07-11");
  });

  it("ultimas_sesiones trae el mejor e1RM de confianza alta de las últimas 12, en orden", async () => {
    const fechas = Array.from({ length: 14 }, (_, i) => `2026-05-${String(i + 1).padStart(2, "0")}`);
    // Cargadas de la más nueva a la más vieja: el orden sale de la fecha, no del id.
    [...fechas].reverse().forEach((fecha, i) => {
      const ex = insertExercise(insertDay(i + 1, fecha), benchId);
      insertSet(ex, 1, 70, 5, 8); // e1rm 86.3
      insertSet(ex, 2, 60, 5, 8); // menos: no cuenta
    });
    const flojo = insertExercise(insertDay(20, "2026-05-20"), benchId);
    insertSet(flojo, 1, 100, 3, 6); // RPE 6: confianza baja, no es sesión de la tarjeta

    const res = await request(app).get("/api/stats").set(AUTH);
    const de = (nombre: string) => res.body.basicos.find((b: { nombre: string }) => b.nombre === nombre);
    expect(de("Flat Bench Press (barra)").ultimas_sesiones).toEqual(
      fechas.slice(2).map((fecha) => ({ fecha, e1rm: 86.3 }))
    );
    expect(de("Mid/High Bar Back Squat").ultimas_sesiones).toEqual([]);
  });

  it("con una sola sesión entrenada, actual_e1rm === mejor_e1rm sin crashear", async () => {
    const d1 = insertExercise(insertDay(1, "2026-07-11"), benchId);
    insertSet(d1, 1, 80, 5, 8);

    const res = await request(app).get("/api/stats").set(AUTH);
    expect(res.status).toBe(200);
    const bench = res.body.basicos.find((b: { nombre: string }) => b.nombre === "Flat Bench Press (barra)");
    expect(bench.actual_e1rm).toBe(bench.mejor_e1rm);
    expect(bench.mejor_e1rm).toBe(98.6);
  });

  it("series incompletas (peso sin reps) no generan e1RM", async () => {
    const dayId = insertDay(1, "2026-07-11");
    const exId = insertExercise(dayId, benchId);
    db.prepare(
      "INSERT INTO program_sets (program_exercise_id, n_serie, real_peso, real_reps, hecha) VALUES (?, 1, 80, NULL, 0)"
    ).run(exId);

    const res = await request(app).get("/api/stats").set(AUTH);
    const bench = res.body.basicos.find((b: { nombre: string }) => b.nombre === "Flat Bench Press (barra)");
    expect(bench.mejor_e1rm).toBeNull();
    expect(bench.actual_e1rm).toBeNull();
  });
});
