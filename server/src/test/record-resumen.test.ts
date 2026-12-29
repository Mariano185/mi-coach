import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import { createTestDb, createTestApp, type TestDb } from "./setup.js";

const db: TestDb = createTestDb();
vi.mock("../db.js", () => ({
  get db() { return db; },
  getSetting: () => null,
  setSetting: () => {},
}));

const AUTH = { "x-coach-key": "test-coach-key" };
const SENTADILLA = "Mid/High Bar Back Squat";
let app: Awaited<ReturnType<typeof createTestApp>>;
let weekId: number;

beforeEach(async () => {
  db.exec("DELETE FROM program_weeks;");
  weekId = Number(
    db.prepare("INSERT INTO program_weeks (semana, fecha_creada) VALUES (1, '2026-12-01')").run().lastInsertRowid
  );
  app = await createTestApp(db);
});

/** Un día con un ejercicio y `n` series vacías. */
function dia(n = 1, nombre = SENTADILLA) {
  const day_id = Number(
    db.prepare("INSERT INTO program_days (week_id, dia, orden) VALUES (?, 1, 0)").run(weekId).lastInsertRowid
  );
  return { day_id, sets: ejercicio(day_id, n, nombre) };
}
function ejercicio(day_id: number, n: number, nombre: string) {
  const ex = (db.prepare("SELECT id FROM exercises WHERE nombre = ?").get(nombre) as { id: number }).id;
  const pe = db
    .prepare("INSERT INTO program_exercises (day_id, exercise_id, orden) VALUES (?, ?, 0)")
    .run(day_id, ex).lastInsertRowid;
  return Array.from({ length: n }, (_, i) =>
    Number(db.prepare("INSERT INTO program_sets (program_exercise_id, n_serie) VALUES (?, ?)").run(pe, i + 1).lastInsertRowid)
  );
}
async function cargar(set: number, real_peso: number, real_reps = 5, real_rpe: number | null = 8) {
  const res = await request(app).patch(`/api/program/sets/${set}`).set(AUTH).send({ real_peso, real_reps, real_rpe });
  expect(res.status).toBe(200);
  const { e1rm, es_record, mejor_e1rm_anterior } = res.body;
  return { e1rm, es_record, mejor_e1rm_anterior };
}

describe("Récord, en la respuesta de guardar una serie", () => {
  it("superar al mejor de las demás es Récord, y dice cuál era", async () => {
    const [a, b] = dia(2).sets;
    const primera = await cargar(a, 100);
    expect(await cargar(b, 105)).toEqual({ e1rm: expect.any(Number), es_record: true, mejor_e1rm_anterior: primera.e1rm });
  });

  it("la primera serie con e1RM no es Récord: no hay con qué comparar", async () => {
    expect(await cargar(dia().sets[0], 100)).toMatchObject({ es_record: false, mejor_e1rm_anterior: null });
  });

  it("igualar o quedar abajo no es Récord", async () => {
    const [a, b, c] = dia(3).sets;
    const { e1rm } = await cargar(a, 100);
    expect(await cargar(b, 100)).toEqual({ e1rm, es_record: false, mejor_e1rm_anterior: e1rm });
    expect(await cargar(c, 95)).toMatchObject({ es_record: false, mejor_e1rm_anterior: e1rm });
  });

  it("la confianza baja no cuenta: ni para ser Récord ni como marca a superar", async () => {
    const [a, b, c] = dia(3).sets;
    const { e1rm } = await cargar(a, 100);
    expect(await cargar(b, 150, 5, 6)).toMatchObject({ es_record: false, mejor_e1rm_anterior: null });
    expect(await cargar(c, 105)).toMatchObject({ es_record: true, mejor_e1rm_anterior: e1rm });
  });

  it("sin RPE no hay e1RM, así que tampoco Récord", async () => {
    const [a, b] = dia(2).sets;
    await cargar(a, 100);
    expect(await cargar(b, 200, 5, null)).toEqual({ e1rm: null, es_record: false, mejor_e1rm_anterior: null });
  });

  it("corregir una serie no la compara contra sí misma", async () => {
    const [a, b] = dia(2).sets;
    const { e1rm } = await cargar(a, 100);
    await cargar(b, 110);
    expect(await cargar(b, 105)).toMatchObject({ es_record: true, mejor_e1rm_anterior: e1rm });
    expect(await cargar(b, 90)).toMatchObject({ es_record: false, mejor_e1rm_anterior: e1rm });
  });

  it("compara contra todas las sesiones, y cada ejercicio por separado", async () => {
    const { e1rm } = await cargar(dia().sets[0], 100);
    await cargar(dia(1, "Conventional Deadlift").sets[0], 200);
    expect(await cargar(dia().sets[0], 105)).toMatchObject({ es_record: true, mejor_e1rm_anterior: e1rm });
  });

  it("un ejercicio que no es de competencia no genera Récord", async () => {
    db.prepare("INSERT OR IGNORE INTO exercises (nombre, categoria, rastrea_e1rm) VALUES ('Prensa', 'Pierna', 0)").run();
    const [a, b] = dia(2, "Prensa").sets;
    await cargar(a, 100);
    expect(await cargar(b, 120)).toMatchObject({ es_record: false, mejor_e1rm_anterior: null });
  });
});

describe("GET /api/program/days/:id/resumen", () => {
  const resumen = (id: number | string) => request(app).get(`/api/program/days/${id}/resumen`).set(AUTH);

  it("trae series, duración, tonelaje y los Récords del día", async () => {
    const { e1rm: anterior } = await cargar(dia().sets[0], 100);
    const { day_id, sets } = dia(3);
    await cargar(sets[0], 105);
    const { e1rm } = await cargar(sets[1], 110, 4);
    db.prepare("UPDATE program_days SET hora_inicio = '18:00:10', hora_fin = '19:15:50' WHERE id = ?").run(day_id);

    const res = await resumen(day_id);
    const { e1rm: mejorDelDia } = db.prepare("SELECT MAX(e1rm) AS e1rm FROM v_program_sets_e1rm").get() as { e1rm: number };
    expect(res.body).toEqual({
      day_id,
      n_series: 3,
      n_series_hechas: 2,
      duracion_min: 75,
      tonelaje: 105 * 5 + 110 * 4,
      records: [{ exercise_id: expect.any(Number), nombre: SENTADILLA, e1rm: mejorDelDia, anterior: expect.any(Number) }],
    });
    expect(res.body.records[0].e1rm).toBeGreaterThanOrEqual(e1rm);
    expect(res.body.records[0].anterior).toBeGreaterThan(anterior);
  });

  it("un Récord superado otro día ya no es de este", async () => {
    await cargar(dia().sets[0], 100);
    const { day_id, sets } = dia();
    await cargar(sets[0], 105);
    expect((await resumen(day_id)).body.records).toHaveLength(1);
    await cargar(dia().sets[0], 110);
    expect((await resumen(day_id)).body.records).toEqual([]);
  });

  it("un día sin empezar y uno sin ejercicios dan cero, no error", async () => {
    const vacio = { n_series_hechas: 0, duracion_min: null, tonelaje: 0, records: [] };
    expect((await resumen(dia(2).day_id)).body).toMatchObject({ n_series: 2, ...vacio });
    const sinEjercicios = db.prepare("INSERT INTO program_days (week_id, dia) VALUES (?, 2)").run(weekId).lastInsertRowid;
    expect((await resumen(Number(sinEjercicios))).body).toMatchObject({ n_series: 0, ...vacio });
  });

  it("404 si no existe y 400 si el id no vale", async () => {
    expect((await resumen(99999)).status).toBe(404);
    expect((await resumen("x")).status).toBe(400);
  });
});
