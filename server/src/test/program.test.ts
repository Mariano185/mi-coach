import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import { createTestDb, createTestApp, hoyALas, type TestDb } from "./setup.js";

// La DB se crea aquí y se expone al mock via closure con getter.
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

function seedWeekWithDay(testDb: TestDb) {
  const weekId = testDb
    .prepare("INSERT INTO program_weeks (semana, nombre, fecha_creada, activa) VALUES (1, 'Test', '2024-01-01', 1)")
    .run().lastInsertRowid as number;

  const dayId = testDb
    .prepare("INSERT INTO program_days (week_id, dia, tipo, titulo, orden) VALUES (?, 1, 'A', 'Día 1', 0)")
    .run(weekId).lastInsertRowid as number;

  const squat = (testDb.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;

  const exId = testDb
    .prepare("INSERT INTO program_exercises (day_id, exercise_id, seccion, reps_text, orden) VALUES (?, ?, 'main', '3×5', 0)")
    .run(dayId, squat).lastInsertRowid as number;

  const insSet = testDb.prepare(
    "INSERT INTO program_sets (program_exercise_id, n_serie, target_reps, target_rpe) VALUES (?, ?, 5, 7)"
  );
  const s1 = insSet.run(exId, 1).lastInsertRowid as number;
  const s2 = insSet.run(exId, 2).lastInsertRowid as number;
  const s3 = insSet.run(exId, 3).lastInsertRowid as number;

  return { weekId, dayId, exId, squat, setIds: [s1, s2, s3] };
}

describe("PATCH /api/program/sets/:id", () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;

  beforeEach(async () => {
    db.exec("DELETE FROM program_weeks;");
    app = await createTestApp(db);
  });

  it("marca hecha=1 automáticamente cuando llegan peso y reps", async () => {
    const { setIds } = seedWeekWithDay(db);

    const res = await request(app)
      .patch(`/api/program/sets/${setIds[0]}`)
      .set(AUTH)
      .send({ real_peso: 95, real_reps: 5, real_rpe: 7 });

    expect(res.status).toBe(200);
    expect(res.body.hecha).toBe(1);
    expect(res.body.real_peso).toBe(95);
    expect(res.body.e1rm).toBe(120.9); // 95×5 @7 → 8 reps proyectadas → 78,6 %
    expect(res.body.e1rm_confianza).toBe("alta");
  });

  it("baja hecha=0 si se borran peso o reps", async () => {
    const { setIds } = seedWeekWithDay(db);

    db.prepare("UPDATE program_sets SET real_peso=100, real_reps=5, hecha=1 WHERE id=?").run(setIds[0]);

    const res = await request(app)
      .patch(`/api/program/sets/${setIds[0]}`)
      .set(AUTH)
      .send({ real_peso: null });

    expect(res.status).toBe(200);
    expect(res.body.hecha).toBe(0);
  });

  it("autosetea fecha y hora_inicio del día al completar la primera serie", async () => {
    const { dayId, setIds } = seedWeekWithDay(db);

    const before = db.prepare("SELECT fecha, hora_inicio FROM program_days WHERE id = ?").get(dayId) as {
      fecha: string | null;
      hora_inicio: string | null;
    };
    expect(before.fecha).toBeNull();
    expect(before.hora_inicio).toBeNull();

    const res = await request(app)
      .patch(`/api/program/sets/${setIds[0]}`)
      .set(AUTH)
      .send({ real_peso: 95, real_reps: 5 });

    expect(res.status).toBe(200);
    const after = db.prepare("SELECT fecha, hora_inicio FROM program_days WHERE id = ?").get(dayId) as {
      fecha: string | null;
      hora_inicio: string | null;
    };
    expect(after.fecha).not.toBeNull();
    expect(after.hora_inicio).not.toBeNull();
  });

  describe("fecha y hora_inicio con el primer valor cargado", () => {
    const dia = (dayId: number) =>
      db.prepare("SELECT fecha, hora_inicio, hora_fin FROM program_days WHERE id = ?").get(dayId) as {
        fecha: string | null;
        hora_inicio: string | null;
        hora_fin: string | null;
      };

    it("cargar solo el peso ya setea fecha y hora_inicio, aunque la serie no quede hecha", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);

      const res = await request(app).patch(`/api/program/sets/${setIds[0]}`).set(AUTH).send({ real_peso: 95 });

      expect(res.body.hecha).toBe(0);
      const d = dia(dayId);
      expect(d.fecha).not.toBeNull();
      expect(d.hora_inicio).not.toBeNull();
      expect(d.hora_fin).toBeNull(); // hora_fin sigue atada a completar una serie
    });

    it("cargar solo el RPE también setea la fecha", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);

      await request(app).patch(`/api/program/sets/${setIds[0]}`).set(AUTH).send({ real_rpe: 8 });

      expect(dia(dayId).fecha).not.toBeNull();
    });

    it("un PATCH sin valores reales (solo notas, o borrar en una serie vacía) no setea la fecha", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);

      await request(app).patch(`/api/program/sets/${setIds[0]}`).set(AUTH).send({ notas: "molestia en el hombro" });
      await request(app).patch(`/api/program/sets/${setIds[1]}`).set(AUTH).send({ real_peso: null });

      expect(dia(dayId)).toMatchObject({ fecha: null, hora_inicio: null });
    });
  });

  describe("hora_fin automática", () => {
    function fechaLocal(d: Date): string {
      const p = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    }
    const horaDia = (dayId: number) =>
      db.prepare("SELECT fecha, hora_inicio, hora_fin FROM program_days WHERE id = ?").get(dayId) as {
        fecha: string | null;
        hora_inicio: string | null;
        hora_fin: string | null;
      };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("completar series de hoy actualiza hora_fin a la última y no pisa hora_inicio", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);

      vi.setSystemTime(hoyALas(18, 0));
      await request(app).patch(`/api/program/sets/${setIds[0]}`).set(AUTH).send({ real_peso: 95, real_reps: 5 });
      expect(horaDia(dayId)).toMatchObject({ hora_inicio: "18:00:00", hora_fin: "18:00:00" });

      vi.setSystemTime(hoyALas(19, 5));
      await request(app).patch(`/api/program/sets/${setIds[1]}`).set(AUTH).send({ real_peso: 95, real_reps: 5 });
      expect(horaDia(dayId)).toMatchObject({
        fecha: fechaLocal(hoyALas(19, 5)),
        hora_inicio: "18:00:00",
        hora_fin: "19:05:00",
      });
    });

    it("completar o editar una serie de un día anterior no cambia su hora_fin", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);
      db.prepare(
        "UPDATE program_days SET fecha = '2020-01-01', hora_inicio = '10:00:00', hora_fin = '11:00:00' WHERE id = ?"
      ).run(dayId);
      db.prepare("UPDATE program_sets SET real_peso = 90, real_reps = 5, hecha = 1 WHERE id = ?").run(setIds[1]);

      vi.setSystemTime(hoyALas(20, 0));
      await request(app).patch(`/api/program/sets/${setIds[0]}`).set(AUTH).send({ real_peso: 95, real_reps: 5 });
      await request(app).patch(`/api/program/sets/${setIds[1]}`).set(AUTH).send({ real_rpe: 8 });

      expect(horaDia(dayId)).toMatchObject({ fecha: "2020-01-01", hora_inicio: "10:00:00", hora_fin: "11:00:00" });
    });

    it("editar el RPE de una serie ya hecha hoy no corre la hora_fin", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);

      vi.setSystemTime(hoyALas(18, 0));
      await request(app).patch(`/api/program/sets/${setIds[0]}`).set(AUTH).send({ real_peso: 95, real_reps: 5 });

      vi.setSystemTime(hoyALas(22, 30));
      await request(app).patch(`/api/program/sets/${setIds[0]}`).set(AUTH).send({ real_rpe: 8 });

      expect(horaDia(dayId).hora_fin).toBe("18:00:00");
    });
  });

  // ADR 0004: el teléfono manda cuándo se cargó la serie, porque puede enviarla más tarde.
  describe("momento de carga (cargada_en)", () => {
    const dia = (dayId: number) =>
      db.prepare("SELECT fecha, hora_inicio, hora_fin FROM program_days WHERE id = ?").get(dayId);
    const cargar = (setId: number, body: object) =>
      request(app).patch(`/api/program/sets/${setId}`).set(AUTH).send(body);

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-12-10T12:00:00Z")); // 09:00 en Argentina
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("una serie enviada al día siguiente conserva la fecha y las horas en que se cargó", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);

      await cargar(setIds[0], { real_peso: 95, real_reps: 5, cargada_en: "2026-12-09T21:10:00.000Z" });
      await cargar(setIds[1], { real_peso: 95, real_reps: 5, cargada_en: "2026-12-09T22:25:30.500Z" });

      expect(dia(dayId)).toEqual({ fecha: "2026-12-09", hora_inicio: "18:10:00", hora_fin: "19:25:30" });
    });

    it("la fecha es la de la zona del atleta: 01:30 UTC todavía es el día anterior", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);
      await cargar(setIds[0], { real_peso: 95, real_reps: 5, cargada_en: "2026-12-09T01:30:00Z" });
      expect(dia(dayId)).toEqual({ fecha: "2026-12-08", hora_inicio: "22:30:00", hora_fin: "22:30:00" });
    });

    it("el mismo instante escrito con otra zona da la misma fecha y hora", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);
      await cargar(setIds[0], { real_peso: 95, real_reps: 5, cargada_en: "2026-12-09T03:30:00+02:00" });
      expect(dia(dayId)).toEqual({ fecha: "2026-12-08", hora_inicio: "22:30:00", hora_fin: "22:30:00" });
    });

    it("una sesión que cruza la medianoche queda en la fecha en que empezó y no corre la hora_fin", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);
      await cargar(setIds[0], { real_peso: 95, real_reps: 5, cargada_en: "2026-12-09T02:50:00Z" }); // 23:50 del 8
      await cargar(setIds[1], { real_peso: 95, real_reps: 5, cargada_en: "2026-12-09T03:10:00Z" }); // 00:10 del 9
      expect(dia(dayId)).toEqual({ fecha: "2026-12-08", hora_inicio: "23:50:00", hora_fin: "23:50:00" });
    });

    it("un instante futuro se trata como ahora", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);
      const res = await cargar(setIds[0], { real_peso: 95, real_reps: 5, cargada_en: "2027-01-05T15:00:00Z" });
      expect(res.status).toBe(200);
      expect(dia(dayId)).toEqual({ fecha: "2026-12-10", hora_inicio: "09:00:00", hora_fin: "09:00:00" });
    });

    it("sin el dato (o en null) usa el reloj del server, como siempre", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);
      await cargar(setIds[0], { real_peso: 95, real_reps: 5 });
      vi.setSystemTime(new Date("2026-12-10T13:00:00Z"));
      await cargar(setIds[1], { real_peso: 95, real_reps: 5, cargada_en: null });
      expect(dia(dayId)).toEqual({ fecha: "2026-12-10", hora_inicio: "09:00:00", hora_fin: "10:00:00" });
    });

    it.each([
      "ayer",
      "",
      "2026-12-09",
      "2026-12-09T21:10:00", // sin zona: no se sabe qué instante es
      "2026-02-30T21:10:00Z",
      "2026-12-09T25:10:00Z",
      1765314600000,
      {},
    ])("rechaza un instante mal formado (%j) y no guarda la serie", async (cargada_en) => {
      const { dayId, setIds } = seedWeekWithDay(db);
      const res = await cargar(setIds[0], { real_peso: 95, real_reps: 5, cargada_en });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/cargada_en/);
      expect(db.prepare("SELECT real_peso, hecha FROM program_sets WHERE id = ?").get(setIds[0])).toEqual({
        real_peso: null,
        hecha: 0,
      });
      expect(dia(dayId)).toEqual({ fecha: null, hora_inicio: null, hora_fin: null });
    });

    it("reenviar una serie que ya había llegado no cambia nada", async () => {
      const { dayId, setIds } = seedWeekWithDay(db);
      await cargar(setIds[0], { real_peso: 95, real_reps: 5, cargada_en: "2026-12-10T10:00:00Z" });
      await cargar(setIds[1], { real_peso: 95, real_reps: 5, cargada_en: "2026-12-10T11:00:00Z" });
      await cargar(setIds[0], { real_peso: 95, real_reps: 5, cargada_en: "2026-12-10T10:00:00Z" });
      expect(dia(dayId)).toEqual({ fecha: "2026-12-10", hora_inicio: "07:00:00", hora_fin: "08:00:00" });
    });
  });

  it("no pisa una fecha ya existente (COALESCE es idempotente)", async () => {
    const { dayId, setIds } = seedWeekWithDay(db);
    db.prepare("UPDATE program_days SET fecha = '2020-01-01' WHERE id = ?").run(dayId);

    await request(app)
      .patch(`/api/program/sets/${setIds[0]}`)
      .set(AUTH)
      .send({ real_peso: 95, real_reps: 5 });

    const day = db.prepare("SELECT fecha FROM program_days WHERE id = ?").get(dayId) as { fecha: string };
    expect(day.fecha).toBe("2020-01-01");
  });

  it("borrar el peso no borra la fecha ya autoseteada", async () => {
    const { dayId, setIds } = seedWeekWithDay(db);

    await request(app)
      .patch(`/api/program/sets/${setIds[0]}`)
      .set(AUTH)
      .send({ real_peso: 95, real_reps: 5 });
    const fechaSeteada = (
      db.prepare("SELECT fecha FROM program_days WHERE id = ?").get(dayId) as { fecha: string }
    ).fecha;

    const res = await request(app)
      .patch(`/api/program/sets/${setIds[0]}`)
      .set(AUTH)
      .send({ real_peso: null });

    expect(res.status).toBe(200);
    expect(res.body.hecha).toBe(0);
    const day = db.prepare("SELECT fecha FROM program_days WHERE id = ?").get(dayId) as { fecha: string };
    expect(day.fecha).toBe(fechaSeteada);
  });

  it("rechaza valores negativos", async () => {
    const { setIds } = seedWeekWithDay(db);
    const res = await request(app)
      .patch(`/api/program/sets/${setIds[0]}`)
      .set(AUTH)
      .send({ real_peso: -10 });
    expect(res.status).toBe(400);
  });

  it("devuelve 404 para una serie inexistente", async () => {
    seedWeekWithDay(db);
    const res = await request(app)
      .patch("/api/program/sets/99999")
      .set(AUTH)
      .send({ real_peso: 100 });
    expect(res.status).toBe(404);
  });
});

describe("POST /api/program/weeks", () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;

  beforeEach(async () => {
    db.exec("DELETE FROM program_weeks;");
    app = await createTestApp(db);
  });

  it("crea una semana completa con días, ejercicios y series", async () => {
    const squat = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;

    const res = await request(app)
      .post("/api/program/weeks")
      .set(AUTH)
      .send({
        semana: 1,
        nombre: "Acumulación",
        bloque: "Bloque 1",
        days: [
          {
            dia: 1,
            tipo: "A",
            titulo: "Squat día",
            exercises: [
              {
                exercise_id: squat,
                seccion: "main",
                reps_text: "3×5",
                carga_text: "~90 kg",
                rpe_text: "7",
                sets: [
                  { n_serie: 1, target_reps: 5, target_rpe: 7 },
                  { n_serie: 2, target_reps: 5, target_rpe: 7 },
                  { n_serie: 3, target_reps: 5, target_rpe: 7 },
                ],
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.id).toBeTypeOf("number");

    const week = db.prepare("SELECT * FROM program_weeks WHERE id = ?").get(res.body.id) as { semana: number; nombre: string } | undefined;
    expect(week?.semana).toBe(1);
    expect(week?.nombre).toBe("Acumulación");

    const days = db.prepare("SELECT * FROM program_days WHERE week_id = ?").all(res.body.id);
    expect(days).toHaveLength(1);

    const sets = db
      .prepare(
        "SELECT ps.* FROM program_sets ps JOIN program_exercises pe ON pe.id = ps.program_exercise_id JOIN program_days pd ON pd.id = pe.day_id WHERE pd.week_id = ?"
      )
      .all(res.body.id);
    expect(sets).toHaveLength(3);
  });

  it("rechaza duplicar la misma semana", async () => {
    const squat = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;
    const body = {
      semana: 1,
      days: [{ dia: 1, tipo: "A", exercises: [{ exercise_id: squat, sets: [{ n_serie: 1 }] }] }],
    };

    await request(app).post("/api/program/weeks").set(AUTH).send(body);
    const res = await request(app).post("/api/program/weeks").set(AUTH).send(body);
    expect(res.status).toBe(409);
  });

  it("rechaza semana sin días", async () => {
    const res = await request(app)
      .post("/api/program/weeks")
      .set(AUTH)
      .send({ semana: 1, days: [] });
    expect(res.status).toBe(400);
  });
});

describe("GET /api/program/weeks/:id", () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;

  beforeEach(async () => {
    db.exec("DELETE FROM program_weeks;");
    app = await createTestApp(db);
  });

  it("devuelve la semana con conteos de series por día", async () => {
    const { weekId, setIds } = seedWeekWithDay(db);

    db.prepare("UPDATE program_sets SET real_peso=100, real_reps=5, hecha=1 WHERE id=?").run(setIds[0]);
    db.prepare("UPDATE program_sets SET real_peso=100, real_reps=5, hecha=1 WHERE id=?").run(setIds[1]);

    const res = await request(app).get(`/api/program/weeks/${weekId}`).set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.semana).toBe(1);
    expect(res.body.days).toHaveLength(1);
    expect(res.body.days[0].n_series).toBe(3);
    expect(res.body.days[0].n_series_hechas).toBe(2);
  });

  it("la semana, el día y el ejercicio dicen qué series están hechas y de qué semana son", async () => {
    const { weekId, dayId, exId, setIds } = seedWeekWithDay(db);
    db.prepare("UPDATE program_sets SET hecha = 1 WHERE id IN (?, ?)").run(setIds[0], setIds[2]);

    const semana = await request(app).get(`/api/program/weeks/${weekId}`).set(AUTH);
    expect(semana.body.days[0].series_hechas_ids.sort()).toEqual([setIds[0], setIds[2]].sort());
    const dia = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(dia.body.exercises[0].series_hechas_ids.sort()).toEqual([setIds[0], setIds[2]].sort());
    const ejercicio = await request(app).get(`/api/program/exercises/${exId}`).set(AUTH);
    expect(ejercicio.body.week_id).toBe(weekId);
  });

  it("el ejercicio trae su implemento y el peso de la barra; uno de nombre libre, vacíos", async () => {
    const { dayId, exId } = seedWeekWithDay(db);
    db.prepare(
      "UPDATE exercises SET implemento = 'barra', barra_kg = 20 WHERE id = (SELECT exercise_id FROM program_exercises WHERE id = ?)"
    ).run(exId);
    const res = await request(app).get(`/api/program/exercises/${exId}`).set(AUTH);
    expect(res.body).toMatchObject({ implemento: "barra", barra_kg: 20 });

    const libre = db
      .prepare("INSERT INTO program_exercises (day_id, nombre_libre, seccion, orden) VALUES (?, 'Plancha', 'core', 9)")
      .run(dayId).lastInsertRowid;
    const resLibre = await request(app).get(`/api/program/exercises/${libre}`).set(AUTH);
    expect(resLibre.body).toMatchObject({ implemento: null, barra_kg: null });
  });

  it("devuelve 404 para semana inexistente", async () => {
    const res = await request(app).get("/api/program/weeks/99999").set(AUTH);
    expect(res.status).toBe(404);
  });
});

describe("target_peso por serie (carga sugerida distinta por fila)", () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;

  beforeEach(async () => {
    db.exec("DELETE FROM program_weeks;");
    app = await createTestApp(db);
  });

  it("POST /program/weeks con target_peso distinto por serie no lo repite entre filas", async () => {
    const squat = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;

    const res = await request(app)
      .post("/api/program/weeks")
      .set(AUTH)
      .send({
        semana: 1,
        days: [
          {
            dia: 1,
            tipo: "A",
            exercises: [
              {
                exercise_id: squat,
                seccion: "main",
                carga_text: "90/85 kg (top set)",
                sets: [
                  { n_serie: 1, target_reps: 5, target_rpe: 8, target_peso: 90 },
                  { n_serie: 2, target_reps: 5, target_rpe: 7, target_peso: 85 },
                  { n_serie: 3, target_reps: 5, target_rpe: 7, target_peso: 85 },
                ],
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(201);

    const day = db.prepare("SELECT id FROM program_days WHERE week_id = ?").get(res.body.id) as { id: number };
    const exercise = db.prepare("SELECT id FROM program_exercises WHERE day_id = ?").get(day.id) as { id: number };
    const exRes = await request(app).get(`/api/program/exercises/${exercise.id}`).set(AUTH);

    expect(exRes.status).toBe(200);
    const sets = exRes.body.sets as Array<{ n_serie: number; target_peso: number | null }>;
    expect(sets.find((s) => s.n_serie === 1)?.target_peso).toBe(90);
    expect(sets.find((s) => s.n_serie === 2)?.target_peso).toBe(85);
    expect(sets.find((s) => s.n_serie === 3)?.target_peso).toBe(85);
  });

  it("POST /program/weeks sin target_peso guarda null (sin inventar un valor)", async () => {
    const squat = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;

    const res = await request(app)
      .post("/api/program/weeks")
      .set(AUTH)
      .send({
        semana: 1,
        days: [
          {
            dia: 1,
            tipo: "A",
            exercises: [
              {
                exercise_id: squat,
                seccion: "main",
                carga_text: "~80 kg",
                sets: [{ n_serie: 1, target_reps: 5, target_rpe: 7 }],
              },
            ],
          },
        ],
      });

    const day = db.prepare("SELECT id FROM program_days WHERE week_id = ?").get(res.body.id) as { id: number };
    const exercise = db.prepare("SELECT id FROM program_exercises WHERE day_id = ?").get(day.id) as { id: number };
    const set = db.prepare("SELECT target_peso FROM program_sets WHERE program_exercise_id = ?").get(exercise.id) as { target_peso: number | null };

    expect(set.target_peso).toBeNull();
  });

  it("PATCH /program/sets/:id/target actualiza target_peso de una serie ya creada", async () => {
    const { setIds } = seedWeekWithDay(db);

    const res = await request(app)
      .patch(`/api/program/sets/${setIds[0]}/target`)
      .set(AUTH)
      .send({ target_peso: 92.5 });

    expect(res.status).toBe(200);
    expect(res.body.target_peso).toBe(92.5);

    const row = db.prepare("SELECT target_peso FROM program_sets WHERE id = ?").get(setIds[0]) as { target_peso: number };
    expect(row.target_peso).toBe(92.5);
  });

  it("PATCH /program/sets/:id/target rechaza valores inválidos", async () => {
    const { setIds } = seedWeekWithDay(db);

    const res = await request(app)
      .patch(`/api/program/sets/${setIds[0]}/target`)
      .set(AUTH)
      .send({ target_peso: -5 });

    expect(res.status).toBe(400);
  });

  it("PATCH /program/sets/:id (valores reales del atleta) sigue funcionando sin cambios", async () => {
    const { setIds } = seedWeekWithDay(db);

    const res = await request(app)
      .patch(`/api/program/sets/${setIds[0]}`)
      .set(AUTH)
      .send({ real_peso: 90, real_reps: 5, real_rpe: 8 });

    expect(res.status).toBe(200);
    expect(res.body.real_peso).toBe(90);
    expect(res.body.hecha).toBe(1);
  });
});

describe("tipo de día libre y opcional (sin restricción A/B)", () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;

  beforeEach(async () => {
    db.exec("DELETE FROM program_weeks;");
    app = await createTestApp(db);
  });

  it("POST /program/weeks crea un día sin tipo", async () => {
    const squat = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;

    const res = await request(app)
      .post("/api/program/weeks")
      .set(AUTH)
      .send({
        semana: 1,
        days: [{ dia: 1, exercises: [{ exercise_id: squat, sets: [{ n_serie: 1 }] }] }],
      });

    expect(res.status).toBe(201);
    const day = db.prepare("SELECT tipo FROM program_days WHERE week_id = ?").get(res.body.id) as { tipo: string | null };
    expect(day.tipo).toBeNull();
  });

  it("POST /program/weeks crea un día con etiqueta de texto libre", async () => {
    const squat = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;

    const res = await request(app)
      .post("/api/program/weeks")
      .set(AUTH)
      .send({
        semana: 1,
        days: [{ dia: 1, tipo: "Piernas", exercises: [{ exercise_id: squat, sets: [{ n_serie: 1 }] }] }],
      });

    expect(res.status).toBe(201);
    const day = db.prepare("SELECT tipo FROM program_days WHERE week_id = ?").get(res.body.id) as { tipo: string | null };
    expect(day.tipo).toBe("Piernas");
  });

  it("día sin tipo: se crea y se lee con tipo null, sin restricción A/B", async () => {
    const weekId = db
      .prepare("INSERT INTO program_weeks (semana, nombre, fecha_creada, activa) VALUES (2, 'Test', '2024-01-01', 1)")
      .run().lastInsertRowid as number;
    const dayId = db
      .prepare("INSERT INTO program_days (week_id, dia, titulo, orden) VALUES (?, 1, 'Día 1', 0)")
      .run(weekId).lastInsertRowid as number;

    const res = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.tipo).toBeNull();
  });

  it("día con etiqueta libre: se lee tal cual, sin normalizar a A/B", async () => {
    const weekId = db
      .prepare("INSERT INTO program_weeks (semana, nombre, fecha_creada, activa) VALUES (3, 'Test', '2024-01-01', 1)")
      .run().lastInsertRowid as number;
    const dayId = db
      .prepare("INSERT INTO program_days (week_id, dia, tipo, titulo, orden) VALUES (?, 1, 'Piernas', 'Día 1', 0)")
      .run(weekId).lastInsertRowid as number;

    const res = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.tipo).toBe("Piernas");
  });

  it("regresión: una semana con días tipo A/B se sigue creando y leyendo igual", async () => {
    const { dayId } = seedWeekWithDay(db); // seedea con tipo 'A'

    const res = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.tipo).toBe("A");
  });

  it("PATCH /program/days/:id guarda notas del coach y se leen después", async () => {
    const { dayId } = seedWeekWithDay(db);

    const patchRes = await request(app)
      .patch(`/api/program/days/${dayId}`)
      .set(AUTH)
      .send({ notas: "Dolor leve en el hombro derecho durante el press." });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.notas).toBe("Dolor leve en el hombro derecho durante el press.");

    const getRes = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(getRes.status).toBe(200);
    expect(getRes.body.notas).toBe("Dolor leve en el hombro derecho durante el press.");
  });

  it("PATCH /program/days/:id con notas del coach vacías las borra (guarda null)", async () => {
    const { dayId } = seedWeekWithDay(db);
    await request(app).patch(`/api/program/days/${dayId}`).set(AUTH).send({ notas: "texto previo" });

    const patchRes = await request(app)
      .patch(`/api/program/days/${dayId}`)
      .set(AUTH)
      .send({ notas: null });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.notas).toBeNull();

    const getRes = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(getRes.body.notas).toBeNull();
  });

  it("PATCH /program/days/:id guarda notas_atleta y se leen después", async () => {
    const { dayId } = seedWeekWithDay(db);

    const patchRes = await request(app)
      .patch(`/api/program/days/${dayId}`)
      .set(AUTH)
      .send({ notas_atleta: "Sentí flojo el hombro en la última serie." });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.notas_atleta).toBe("Sentí flojo el hombro en la última serie.");

    const getRes = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(getRes.status).toBe(200);
    expect(getRes.body.notas_atleta).toBe("Sentí flojo el hombro en la última serie.");
  });

  it("PATCH /program/days/:id con notas_atleta null la borra", async () => {
    const { dayId } = seedWeekWithDay(db);
    await request(app).patch(`/api/program/days/${dayId}`).set(AUTH).send({ notas_atleta: "texto previo" });

    const patchRes = await request(app)
      .patch(`/api/program/days/${dayId}`)
      .set(AUTH)
      .send({ notas_atleta: null });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.notas_atleta).toBeNull();

    const getRes = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(getRes.body.notas_atleta).toBeNull();
  });

  it("notas (coach) y notas_atleta son canales independientes", async () => {
    const { dayId } = seedWeekWithDay(db);

    await request(app).patch(`/api/program/days/${dayId}`).set(AUTH).send({ notas: "coach" });
    await request(app).patch(`/api/program/days/${dayId}`).set(AUTH).send({ notas_atleta: "atleta" });

    const getRes = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(getRes.body.notas).toBe("coach");
    expect(getRes.body.notas_atleta).toBe("atleta");

    // Pisar solo notas_atleta no debe tocar notas del coach.
    await request(app).patch(`/api/program/days/${dayId}`).set(AUTH).send({ notas_atleta: "otra" });
    const getRes2 = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(getRes2.body.notas).toBe("coach");
    expect(getRes2.body.notas_atleta).toBe("otra");
  });

  it("POST /program/weeks persiste notas del coach del día", async () => {
    const squat = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;

    const postRes = await request(app)
      .post("/api/program/weeks")
      .set(AUTH)
      .send({
        semana: 2,
        days: [
          {
            dia: 1,
            notas: "Ojo con el hombro derecho.",
            exercises: [{ exercise_id: squat, sets: [{ n_serie: 1 }] }],
          },
        ],
      });
    expect(postRes.status).toBe(201);

    const weekRes = await request(app).get(`/api/program/weeks/${postRes.body.id}`).set(AUTH);
    const dayId = weekRes.body.days[0].id as number;

    const getRes = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(getRes.body.notas).toBe("Ojo con el hombro derecho.");
    expect(getRes.body.notas_atleta).toBeNull();
  });
});

describe("semanas y mesociclos", () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;

  beforeEach(async () => {
    db.exec("DELETE FROM program_weeks; DELETE FROM mesociclos;");
    app = await createTestApp(db);
  });

  function seedMesociclo(nombre: string): number {
    return db
      .prepare("INSERT INTO mesociclos (nombre, orden, fecha_creada) VALUES (?, 0, '2026-01-01')")
      .run(nombre).lastInsertRowid as number;
  }

  it("dos mesociclos distintos pueden tener ambos una semana 1", async () => {
    const m1 = seedMesociclo("Acumulación");
    const m2 = seedMesociclo("Fuerza");
    const squat = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;
    const body = (mesociclo_id: number) => ({
      semana: 1,
      mesociclo_id,
      days: [{ dia: 1, exercises: [{ exercise_id: squat, sets: [{ n_serie: 1 }] }] }],
    });

    const res1 = await request(app).post("/api/program/weeks").set(AUTH).send(body(m1));
    const res2 = await request(app).post("/api/program/weeks").set(AUTH).send(body(m2));

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);
  });

  it("rechaza duplicar semana dentro del mismo mesociclo", async () => {
    const m1 = seedMesociclo("Acumulación");
    const squat = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;
    const body = {
      semana: 1,
      mesociclo_id: m1,
      days: [{ dia: 1, exercises: [{ exercise_id: squat, sets: [{ n_serie: 1 }] }] }],
    };

    const res1 = await request(app).post("/api/program/weeks").set(AUTH).send(body);
    const res2 = await request(app).post("/api/program/weeks").set(AUTH).send(body);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(409);
  });

  it("crear una semana sin mesociclo_id sigue funcionando (queda huérfana)", async () => {
    const squat = (db.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;
    const res = await request(app)
      .post("/api/program/weeks")
      .set(AUTH)
      .send({
        semana: 1,
        days: [{ dia: 1, exercises: [{ exercise_id: squat, sets: [{ n_serie: 1 }] }] }],
      });

    expect(res.status).toBe(201);
    const week = db.prepare("SELECT mesociclo_id FROM program_weeks WHERE id = ?").get(res.body.id) as {
      mesociclo_id: number | null;
    };
    expect(week.mesociclo_id).toBeNull();
  });

  it("GET /weeks?mesociclo_id=N filtra correctamente", async () => {
    const m1 = seedMesociclo("Acumulación");
    const m2 = seedMesociclo("Fuerza");
    db.prepare("INSERT INTO program_weeks (semana, fecha_creada, mesociclo_id) VALUES (1, '2026-01-01', ?)").run(m1);
    db.prepare("INSERT INTO program_weeks (semana, fecha_creada, mesociclo_id) VALUES (2, '2026-01-01', ?)").run(m1);
    db.prepare("INSERT INTO program_weeks (semana, fecha_creada, mesociclo_id) VALUES (1, '2026-01-01', ?)").run(m2);

    const res = await request(app).get(`/api/program/weeks?mesociclo_id=${m1}`).set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.every((w: { mesociclo_id: number }) => w.mesociclo_id === m1)).toBe(true);
  });

  it("GET /weeks sin filtro sigue devolviendo todas (retrocompatibilidad)", async () => {
    const m1 = seedMesociclo("Acumulación");
    db.prepare("INSERT INTO program_weeks (semana, fecha_creada, mesociclo_id) VALUES (1, '2026-01-01', ?)").run(m1);
    db.prepare("INSERT INTO program_weeks (semana, fecha_creada, mesociclo_id) VALUES (1, '2026-01-01', NULL)").run();

    const res = await request(app).get("/api/program/weeks").set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  it("PATCH /weeks/:id reasigna una semana de un mesociclo a otro", async () => {
    const m1 = seedMesociclo("Acumulación");
    const m2 = seedMesociclo("Fuerza");
    const weekId = db
      .prepare("INSERT INTO program_weeks (semana, fecha_creada, mesociclo_id) VALUES (1, '2026-01-01', ?)")
      .run(m1).lastInsertRowid as number;

    const res = await request(app)
      .patch(`/api/program/weeks/${weekId}`)
      .set(AUTH)
      .send({ mesociclo_id: m2, semana: 3 });

    expect(res.status).toBe(200);
    expect(res.body.mesociclo_id).toBe(m2);
    expect(res.body.semana).toBe(3);
  });

  it("PATCH /weeks/:id rechaza mover a un mesociclo_id inexistente", async () => {
    const m1 = seedMesociclo("Acumulación");
    const weekId = db
      .prepare("INSERT INTO program_weeks (semana, fecha_creada, mesociclo_id) VALUES (1, '2026-01-01', ?)")
      .run(m1).lastInsertRowid as number;

    const res = await request(app)
      .patch(`/api/program/weeks/${weekId}`)
      .set(AUTH)
      .send({ mesociclo_id: 99999 });

    expect(res.status).toBe(400);
  });
});

// Crea un día con 3 ejercicios (orden 0,1,2) para los tests de reorder.
// No reutiliza seedWeekWithDay (crea uno solo) porque otros 6+ tests dependen de esa forma.
function seedTresEjercicios(testDb: TestDb) {
  const weekId = testDb
    .prepare("INSERT INTO program_weeks (semana, nombre, fecha_creada, activa) VALUES (1, 'Test', '2024-01-01', 1)")
    .run().lastInsertRowid as number;

  const dayId = testDb
    .prepare("INSERT INTO program_days (week_id, dia, tipo, titulo, orden) VALUES (?, 1, 'A', 'Día 1', 0)")
    .run(weekId).lastInsertRowid as number;

  const squat = (testDb.prepare("SELECT id FROM exercises WHERE nombre = 'Mid/High Bar Back Squat'").get() as { id: number }).id;
  const bench = (testDb.prepare("SELECT id FROM exercises WHERE nombre = 'Flat Bench Press (barra)'").get() as { id: number }).id;
  const deadlift = (testDb.prepare("SELECT id FROM exercises WHERE nombre = 'Conventional Deadlift'").get() as { id: number }).id;

  const insEx = testDb.prepare(
    "INSERT INTO program_exercises (day_id, exercise_id, seccion, orden) VALUES (?, ?, 'main', ?)"
  );
  const a = insEx.run(dayId, squat, 0).lastInsertRowid as number;
  const b = insEx.run(dayId, bench, 1).lastInsertRowid as number;
  const c = insEx.run(dayId, deadlift, 2).lastInsertRowid as number;

  return { weekId, dayId, a, b, c };
}

describe("POST /api/program/days/:id/exercises/reorder", () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;

  beforeEach(async () => {
    db.exec("DELETE FROM program_weeks;");
    app = await createTestApp(db);
  });

  it("reasigna orden 0..n-1 en el orden del array", async () => {
    const { dayId, a, b, c } = seedTresEjercicios(db);

    const res = await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [c, a, b] });

    expect(res.status).toBe(200);
    const ordenes = db
      .prepare("SELECT id, orden FROM program_exercises WHERE day_id = ? ORDER BY orden")
      .all(dayId) as Array<{ id: number; orden: number }>;
    expect(ordenes).toEqual([
      { id: c, orden: 0 },
      { id: a, orden: 1 },
      { id: b, orden: 2 },
    ]);
  });

  it("devuelve los ejercicios ya reordenados", async () => {
    const { dayId, a, b, c } = seedTresEjercicios(db);

    const res = await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [c, a, b] });

    expect(res.body.ok).toBe(true);
    expect(res.body.exercises.map((e: { id: number }) => e.id)).toEqual([c, a, b]);
    expect(res.body.exercises[0]).toHaveProperty("nombre");
    expect(res.body.exercises[0]).toHaveProperty("n_series");
  });

  it("normaliza órdenes duplicados heredados", async () => {
    const { dayId, a, b, c } = seedTresEjercicios(db);
    db.prepare("UPDATE program_exercises SET orden = 0 WHERE day_id = ?").run(dayId);

    const res = await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [a, b, c] });

    expect(res.status).toBe(200);
    const ordenes = db
      .prepare("SELECT orden FROM program_exercises WHERE day_id = ? ORDER BY id")
      .all(dayId) as Array<{ orden: number }>;
    expect(ordenes.map((o) => o.orden)).toEqual([0, 1, 2]);
  });

  it("400 si faltan ids", async () => {
    const { dayId, a, b } = seedTresEjercicios(db);

    const res = await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [a, b] });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/3/);
  });

  it("400 si sobran ids", async () => {
    const { dayId, a, b, c } = seedTresEjercicios(db);

    const res = await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [a, b, c, 999999] });

    expect(res.status).toBe(400);
  });

  it("400 si hay ids duplicados", async () => {
    const { dayId, a, b } = seedTresEjercicios(db);

    const res = await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [a, a, b] });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/duplicado/);
  });

  it("400 si ids no es un array", async () => {
    const { dayId } = seedTresEjercicios(db);

    const res = await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: 5 });

    expect(res.status).toBe(400);
  });

  it("400 si un id pertenece a otro día", async () => {
    const { dayId, a, b } = seedTresEjercicios(db);
    const { a: otroEx } = seedTresEjercicios(db);

    const res = await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [otroEx, a, b] }); // reemplaza a c por un ejercicio ajeno, mismo length

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no pertenece/);
  });

  it("404 si el día no existe", async () => {
    const res = await request(app)
      .post("/api/program/days/999999/exercises/reorder")
      .set(AUTH)
      .send({ ids: [] });

    expect(res.status).toBe(404);
  });

  it("no modifica nada si la validación falla", async () => {
    const { dayId, a, b } = seedTresEjercicios(db);
    const antes = db
      .prepare("SELECT id, orden FROM program_exercises WHERE day_id = ? ORDER BY id")
      .all(dayId);

    const res = await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [a, b] }); // falta uno

    expect(res.status).toBe(400);
    const despues = db
      .prepare("SELECT id, orden FROM program_exercises WHERE day_id = ? ORDER BY id")
      .all(dayId);
    expect(despues).toEqual(antes);
  });

  it("acepta un día sin ejercicios con ids vacío", async () => {
    const weekId = db
      .prepare("INSERT INTO program_weeks (semana, nombre, fecha_creada, activa) VALUES (1, 'Test', '2024-01-01', 1)")
      .run().lastInsertRowid as number;
    const dayId = db
      .prepare("INSERT INTO program_days (week_id, dia, orden) VALUES (?, 1, 0)")
      .run(weekId).lastInsertRowid as number;

    const res = await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [] });

    expect(res.status).toBe(200);
    expect(res.body.exercises).toEqual([]);
  });

  it("GET /days/:id devuelve los ejercicios en el nuevo orden", async () => {
    const { dayId, a, b, c } = seedTresEjercicios(db);

    await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [b, c, a] });

    const res = await request(app).get(`/api/program/days/${dayId}`).set(AUTH);
    expect(res.body.exercises.map((e: { id: number }) => e.id)).toEqual([b, c, a]);
  });

  it("nombre_ejercicios respeta el orden de los ejercicios tras el reorder", async () => {
    const { weekId, dayId, a, b, c } = seedTresEjercicios(db);

    await request(app)
      .post(`/api/program/days/${dayId}/exercises/reorder`)
      .set(AUTH)
      .send({ ids: [c, a, b] });

    const res = await request(app).get(`/api/program/weeks/${weekId}`).set(AUTH);
    const dia = res.body.days.find((d: { id: number }) => d.id === dayId);
    expect(dia.nombre_ejercicios).toBe("Conventional Deadlift · Mid/High Bar Back Squat · Flat Bench Press (barra)");
  });
});
