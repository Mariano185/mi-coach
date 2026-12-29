import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import { createTestDb, createTestApp, type TestDb } from "./setup.js";

const db: TestDb = createTestDb();
vi.mock("../db.js", () => ({
  get db() { return db; },
  getSetting: () => null,
  setSetting: () => {},
}));

let app: Awaited<ReturnType<typeof createTestApp>>;
let banca: number;

const insertar = (sql: string, ...valores: unknown[]) =>
  Number(db.prepare(sql).run(...valores).lastInsertRowid);
const get = (ruta: string) => request(app).get(ruta).set("x-coach-key", "test-coach-key");

beforeEach(async () => {
  db.exec("DELETE FROM program_weeks; DELETE FROM ejercicio_musculos; DELETE FROM musculos;");
  banca = (db.prepare("SELECT id FROM exercises WHERE nombre LIKE 'Flat Bench%'").get() as { id: number }).id;
  const pecho = insertar("INSERT INTO musculos (nombre, grupo) VALUES ('Pecho', 'pecho')");
  const triceps = insertar("INSERT INTO musculos (nombre, grupo) VALUES ('Tríceps', 'brazo')");
  const asignar = "INSERT INTO ejercicio_musculos (exercise_id, musculo_id, rol, orden, fraccion_volumen) VALUES (?, ?, ?, 1, ?)";
  insertar(asignar, banca, pecho, "agonista", 1);
  insertar(asignar, banca, triceps, "sinergista", 0.5);
  app = await createTestApp(db);
});

/** Una semana con un día de banca: `total` series y las primeras `hechas` completas. */
function semana(n: number, total: number, hechas: number, exercise_id: number | null = banca) {
  const week_id = insertar("INSERT INTO program_weeks (semana, fecha_creada) VALUES (?, '2026-12-01')", n);
  const day_id = insertar("INSERT INTO program_days (week_id, dia, orden) VALUES (?, 1, 0)", week_id);
  const pe = insertar(
    "INSERT INTO program_exercises (day_id, exercise_id, nombre_libre, orden) VALUES (?, ?, ?, 0)",
    day_id, exercise_id, exercise_id ? null : "Plancha"
  );
  const sets = Array.from({ length: total }, (_, i) =>
    insertar("INSERT INTO program_sets (program_exercise_id, n_serie, hecha) VALUES (?, ?, ?)", pe, i + 1, i < hechas ? 1 : 0)
  );
  return { week_id, sets };
}

describe("GET /api/program/weeks/:id/volumen", () => {
  it("series programadas y completadas por músculo, de la vista y de mayor a menor", async () => {
    const { week_id } = semana(1, 4, 3);
    semana(2, 5, 5); // otra semana no se mezcla
    const res = await get(`/api/program/weeks/${week_id}/volumen`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject([
      { week_id, musculo: "Pecho", series_programadas: 4, series_completadas: 3 },
      { week_id, musculo: "Tríceps", series_programadas: 2, series_completadas: 1.5 },
    ]);
    expect(res.body).toHaveLength(2);
  });

  it("sin series hechas muestra lo programado con 0 completadas", async () => {
    const { week_id } = semana(1, 4, 0);
    const res = await get(`/api/program/weeks/${week_id}/volumen`);
    expect(res.body.map((m: { series_completadas: number }) => m.series_completadas)).toEqual([0, 0]);
    expect(res.body[0].series_programadas).toBe(4);
  });

  it("una semana sin ejercicios del catálogo devuelve una lista vacía", async () => {
    const { week_id } = semana(1, 3, 1, null);
    const res = await get(`/api/program/weeks/${week_id}/volumen`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("404 si la semana no existe y 400 si el id no es un número", async () => {
    expect((await get("/api/program/weeks/9999/volumen")).status).toBe(404);
    expect((await get("/api/program/weeks/x/volumen")).status).toBe(400);
  });
});

describe("GET /api/program/weeks?avance=1", () => {
  it("suma el avance de cada semana, y cuáles son las series hechas", async () => {
    const una = semana(1, 4, 3);
    const vacia = insertar("INSERT INTO program_weeks (semana, fecha_creada) VALUES (2, '2026-12-08')");
    const res = await get("/api/program/weeks?avance=1");
    expect(res.body).toMatchObject([
      { id: vacia, n_series: 0, n_series_hechas: 0, series_hechas_ids: [] },
      { id: una.week_id, n_series: 4, n_series_hechas: 3, series_hechas_ids: una.sets.slice(0, 3) },
    ]);
  });

  it("sin el parámetro la respuesta es la de siempre", async () => {
    semana(1, 4, 3);
    const res = await get("/api/program/weeks");
    expect(res.body[0]).not.toHaveProperty("n_series");
    expect(res.body[0]).not.toHaveProperty("series_hechas_ids");
  });
});
