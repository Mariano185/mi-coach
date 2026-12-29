import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import { createTestDb, createTestApp, type TestDb } from "./setup.js";

const db: TestDb = createTestDb();
vi.mock("../db.js", () => ({
  get db() { return db; },
  getSetting: () => null,
  setSetting: () => {},
}));

const HOY = "2026-12-29";
let app: Awaited<ReturnType<typeof createTestApp>>;

beforeEach(async () => {
  db.exec("DELETE FROM program_weeks;");
  // Las 22:30 en Argentina, cuando en UTC ya es el día siguiente.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-30T01:30:00Z") });
  app = await createTestApp(db);
});
afterEach(() => vi.useRealTimers());

const insertar = (sql: string, ...valores: unknown[]) =>
  Number(db.prepare(sql).run(...valores).lastInsertRowid);

function semana(n: number, fecha_creada = "2026-12-20") {
  return insertar("INSERT INTO program_weeks (semana, fecha_creada) VALUES (?, ?)", n, fecha_creada);
}
/** Un día con dos series y las primeras `hechas` completas. `fecha`: cuándo se empezó. */
function dia(week_id: number, n: number, { hechas = 0, fecha = null as string | null, series = 2, inicio = null as string | null } = {}) {
  const id = insertar(
    "INSERT INTO program_days (week_id, dia, orden, fecha, hora_inicio) VALUES (?, ?, ?, ?, ?)",
    week_id, n, n, fecha, inicio
  );
  const pe = insertar("INSERT INTO program_exercises (day_id, nombre_libre, orden) VALUES (?, 'Remo', 0)", id);
  for (let i = 1; i <= series; i++) {
    insertar("INSERT INTO program_sets (program_exercise_id, n_serie, hecha) VALUES (?, ?, ?)", pe, i, i <= hechas ? 1 : 0);
  }
  return id;
}
const hoy = async () => {
  const res = await request(app).get("/api/program/hoy").set("x-coach-key", "test-coach-key");
  expect(res.status).toBe(200);
  return res.body;
};

describe("GET /api/program/hoy", () => {
  it("sin nada empezado, el primer día sin series hechas", async () => {
    const w = semana(1);
    dia(w, 1, { hechas: 2, fecha: "2026-12-27" });
    const dos = dia(w, 2);
    dia(w, 3);
    expect(await hoy()).toEqual({ fecha: HOY, week_id: w, day_id: dos });
  });

  it("el día empezado hoy manda, aunque haya otro antes sin empezar", async () => {
    const w = semana(1);
    dia(w, 1);
    const dos = dia(w, 2, { hechas: 1, fecha: HOY });
    expect((await hoy()).day_id).toBe(dos);
  });

  it("completar el día de hoy no pasa al siguiente", async () => {
    const w = semana(1);
    const uno = dia(w, 1, { hechas: 2, fecha: HOY });
    dia(w, 2);
    expect((await hoy()).day_id).toBe(uno);
  });

  it("si hoy se empezaron dos, el que falta terminar", async () => {
    const w = semana(1);
    const uno = dia(w, 1, { hechas: 1, fecha: HOY, inicio: "10:00:00" });
    dia(w, 2, { hechas: 2, fecha: HOY, inicio: "18:00:00" });
    expect((await hoy()).day_id).toBe(uno);
  });

  it("un día a medias de otra fecha no vuelve solo", async () => {
    const w = semana(1);
    dia(w, 1, { hechas: 1, fecha: "2026-12-28" });
    const dos = dia(w, 2);
    expect((await hoy()).day_id).toBe(dos);
  });

  it("un día salteado sigue tocando aunque después se haya hecho otro", async () => {
    const w = semana(1);
    const uno = dia(w, 1);
    dia(w, 2, { hechas: 2, fecha: "2026-12-28" });
    dia(w, 3);
    expect((await hoy()).day_id).toBe(uno);
  });

  it("mira la última semana que se creó, no la de número más alto", async () => {
    dia(semana(5), 1);
    const nueva = semana(1); // mesociclo nuevo: vuelve a empezar la cuenta
    const uno = dia(nueva, 1);
    expect(await hoy()).toMatchObject({ week_id: nueva, day_id: uno });
  });

  it("un día empezado hoy de una semana anterior también cuenta", async () => {
    const vieja = dia(semana(1), 3, { hechas: 1, fecha: HOY });
    const w = semana(2);
    dia(w, 1);
    expect(await hoy()).toMatchObject({ week_id: w, day_id: vieja });
  });

  it("sin días por empezar no toca ninguno", async () => {
    const w = semana(1);
    dia(w, 1, { hechas: 2, fecha: "2026-12-27" });
    dia(w, 2, { hechas: 1, fecha: "2026-12-28" });
    dia(w, 3, { series: 0 }); // sin series no hay nada para empezar
    expect(await hoy()).toEqual({ fecha: HOY, week_id: w, day_id: null });
  });

  it("sin semanas cargadas", async () => {
    expect(await hoy()).toEqual({ fecha: HOY, week_id: null, day_id: null });
  });
});
