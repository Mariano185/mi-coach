import { Router } from "express";
import { db } from "../db.js";
import { calendarioDesdeDb, diaSiguiente } from "../calendario.js";
import { esFecha } from "../validacion/fecha.js";
import type { IngestaDiaria, NutricionDia, NutricionRangoDia, PasosDiarios } from "../types.js";

// Vista del día de Nutrición: lo que el atleta comió en una fecha junto con el Objetivo
// nutricional que regía ese día (reglas de fechas del ADR 0003, en calendario.ts).
export const nutricionRouter = Router();

// GET /api/nutricion/dia?fecha=YYYY-MM-DD — { fecha, ingesta | null, objetivo | null, pasos | null }.
nutricionRouter.get("/dia", (req, res) => {
  const { fecha } = req.query;
  if (!esFecha(fecha)) return res.status(400).json({ error: "fecha requerida en formato YYYY-MM-DD" });

  const ingesta = (db.prepare("SELECT * FROM ingesta_diaria WHERE fecha = ?").get(fecha) as
    | IngestaDiaria
    | undefined) ?? null;
  const objetivo = calendarioDesdeDb(db).objetivoEn(fecha);
  const pasos = (db.prepare("SELECT * FROM pasos_diarios WHERE fecha = ?").get(fecha) as
    | PasosDiarios
    | undefined) ?? null;
  res.json({ fecha, ingesta, objetivo, pasos } satisfies NutricionDia);
});

const MAX_DIAS = 366;

// GET /api/nutricion/rango?desde=YYYY-MM-DD&hasta=YYYY-MM-DD — una fila por fecha del rango
// (inclusivo), ascendente: { fecha, ingesta | null, objetivo | null }.
nutricionRouter.get("/rango", (req, res) => {
  const { desde, hasta } = req.query;
  if (!esFecha(desde) || !esFecha(hasta)) {
    return res.status(400).json({ error: "desde y hasta requeridas en formato YYYY-MM-DD" });
  }
  const dias = (Date.parse(hasta) - Date.parse(desde)) / 86_400_000 + 1;
  if (dias < 1) return res.status(400).json({ error: "desde no puede ser posterior a hasta" });
  if (dias > MAX_DIAS) return res.status(400).json({ error: `el rango no puede superar ${MAX_DIAS} días` });

  const cargadas = db
    .prepare("SELECT * FROM ingesta_diaria WHERE fecha BETWEEN ? AND ?")
    .all(desde, hasta) as IngestaDiaria[];
  const porFecha = new Map(cargadas.map((i) => [i.fecha, i]));
  const calendario = calendarioDesdeDb(db);

  const filas: NutricionRangoDia[] = [];
  for (let fecha = desde; fecha <= hasta; fecha = diaSiguiente(fecha)) {
    filas.push({ fecha, ingesta: porFecha.get(fecha) ?? null, objetivo: calendario.objetivoEn(fecha) });
  }
  res.json(filas);
});
