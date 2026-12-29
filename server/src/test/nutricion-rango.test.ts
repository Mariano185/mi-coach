// GET /api/nutricion/rango: la Ingesta diaria y el objetivo vigente de cada fecha entre dos.
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createTestApp, createTestDb, type TestDb } from "./setup.js";
import type { NutricionRangoDia } from "../types.js";

const db: TestDb = createTestDb();

vi.mock("../db.js", () => ({
  get db() { return db; },
  getSetting: () => null,
  setSetting: () => {},
}));

const AUTH = { "x-coach-key": "test-coach-key" };
type App = Awaited<ReturnType<typeof createTestApp>>;
let app: App;

/** Una Semana de programa con sus fechas entrenadas y, si tiene, su objetivo de kcal. */
function semana(id: number, sesiones: string[], objetivo?: { kcal: number; desde: string }) {
  db.prepare(
    `INSERT INTO program_weeks (id, semana, objetivo_kcal, objetivo_proteina_g, objetivo_carbohidratos_g,
       objetivo_grasas_g, objetivos_pautados_en, fecha_creada) VALUES (?, ?, ?, ?, ?, ?, ?, '2026-12-01')`
  ).run(id, id, ...(objetivo ? [objetivo.kcal, 180, 300, 70, objetivo.desde] : [null, null, null, null, null]));
  sesiones.forEach((fecha, i) =>
    db.prepare("INSERT INTO program_days (week_id, dia, titulo, fecha, orden) VALUES (?, ?, ?, ?, ?)")
      .run(id, i + 1, `Día ${i + 1}`, fecha, i)
  );
}
const cargar = (fecha: string, kcal: number) =>
  request(app).put("/api/ingesta").set(AUTH)
    .send({ fecha, kcal, proteina_g: 150, carbohidratos_g: 250, grasas_g: 60 });

const pedir = (desde: string, hasta: string) =>
  request(app).get(`/api/nutricion/rango?desde=${desde}&hasta=${hasta}`).set(AUTH);
async function objetivos(desde: string, hasta: string) {
  const { body } = await pedir(desde, hasta);
  return (body as NutricionRangoDia[]).map((d) => [d.fecha.slice(5), d.objetivo?.kcal ?? null]);
}

beforeEach(async () => {
  db.exec("DELETE FROM ingesta_diaria; DELETE FROM program_weeks;");
  app = await createTestApp(db);
});

describe("GET /api/nutricion/rango", () => {
  it("devuelve todas las fechas en orden; las que no se cargaron van con ingesta null, nunca 0", async () => {
    await cargar("2026-11-30", 2500);
    await cargar("2026-12-02", 2600);
    const { status, body } = await pedir("2026-11-30", "2026-12-02");
    expect(status).toBe(200);
    expect((body as NutricionRangoDia[]).map((d) => [d.fecha, d.ingesta?.kcal ?? null])).toEqual([
      ["2026-11-30", 2500],
      ["2026-12-01", null],
      ["2026-12-02", 2600],
    ]);
    expect(body[1]).toEqual({ fecha: "2026-12-01", ingesta: null, objetivo: null });
  });

  it("una semana sin objetivo hereda el anterior", async () => {
    semana(1, ["2026-12-02"], { kcal: 2400, desde: "2026-12-01" });
    semana(2, ["2026-12-04"]);
    expect(await objetivos("2026-11-30", "2026-12-04")).toEqual([
      ["11-30", null],
      ["12-01", 2400],
      ["12-02", 2400],
      ["12-03", 2400],
      ["12-04", 2400],
    ]);
  });

  it("un objetivo pautado tarde no corre para los días previos de su semana", async () => {
    semana(1, ["2026-12-02"], { kcal: 2400, desde: "2026-12-01" });
    semana(2, ["2026-12-03", "2026-12-06"], { kcal: 2700, desde: "2026-12-05" });
    expect(await objetivos("2026-12-03", "2026-12-06")).toEqual([
      ["12-03", 2400],
      ["12-04", 2400],
      ["12-05", 2700],
      ["12-06", 2700],
    ]);
  });

  it("dice lo mismo que la vista del día", async () => {
    semana(1, ["2026-12-02"], { kcal: 2400, desde: "2026-12-01" });
    await cargar("2026-12-02", 2300);
    const { body } = await pedir("2026-12-02", "2026-12-02");
    const dia = (await request(app).get("/api/nutricion/dia?fecha=2026-12-02").set(AUTH)).body;
    expect(body).toEqual([{ fecha: dia.fecha, ingesta: dia.ingesta, objetivo: dia.objetivo }]);
  });

  it.each([
    ["sin fechas", ""],
    ["sin hasta", "?desde=2026-12-01"],
    ["fecha mal escrita", "?desde=2026-12-01&hasta=ayer"],
    ["al revés", "?desde=2026-12-05&hasta=2026-12-01"],
    ["más de un año", "?desde=2025-01-01&hasta=2026-12-01"],
  ])("rechaza un rango inválido: %s", async (_caso, consulta) => {
    const res = await request(app).get(`/api/nutricion/rango${consulta}`).set(AUTH);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});
