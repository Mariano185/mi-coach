import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import useSWR from "swr";
import { api } from "../../api";
import type { ProgramDayDetail, ProgramExerciseCard, Seccion } from "../../types";
import { swrKeys } from "../../swr";
import { IconBack, IconLayers } from "../../components/icons";
import { CoachNotes } from "../../components/CoachNotes";
import { Expandable } from "../../components/Expandable";
import { hoyLocal } from "../../fecha";
import { useHoja } from "../../hojas/useHoja";
import { rutas } from "../../marco/rutas";
import { useIr } from "../../marco/transicion";

const SECCION_LABEL: Record<Seccion, string> = {
  main: "Básicos",
  accesorio: "Accesorios",
  core: "Core / Opcional",
};
const SECCION_ORDER: Seccion[] = ["main", "accesorio", "core"];

function hhmm(hora: string | null | undefined): string | null {
  return hora ? hora.slice(0, 5) : null;
}

export function DayView() {
  const { dayId: dayIdParam } = useParams();
  const dayId = Number(dayIdParam);
  const ir = useIr();
  const { abrir } = useHoja();

  const valid = Number.isInteger(dayId);
  const dayKey = valid ? swrKeys.programDay(dayId) : null;
  const { data, error, mutate } = useSWR<ProgramDayDetail>(dayKey);

  // Campos de sesión editables localmente, sincronizados al blur.
  // fecha/hora_inicio se autosetean solas en el server al cargar el primer valor de una serie
  // (PATCH /program/sets/:id); estos inputs quedan para corregir cargas en diferido.
  // Un día sin fecha muestra el input VACÍO: abrirlo para mirar no lo fecha.
  const [fecha, setFecha] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFin, setHoraFin] = useState("");
  const [notasAtleta, setNotasAtleta] = useState("");

  // Sembrar las notas desde el dato cargado (una vez por día).
  const seededFor = useRef<number | null>(null);
  useEffect(() => {
    if (!data || seededFor.current === dayId) return;
    seededFor.current = dayId;
    setNotasAtleta(data.notas_atleta ?? "");
  }, [data, dayId]);

  // Fecha y horas siguen al server cada vez que cambian ahí (no solo la primera vez): SWR
  // puede mostrar primero el día cacheado sin fecha y recién después la que autoseteó el
  // server al cargar una serie.
  // Las horas autoseteadas vienen con segundos ("16:08:55"): se muestran como HH:MM, que es
  // lo que entra en el input en mobile, y solo se guardan si cambió la hora o el minuto.
  const inicioServer = hhmm(data?.hora_inicio);
  const finServer = hhmm(data?.hora_fin);
  useEffect(() => setFecha(data?.fecha ?? ""), [data?.fecha]);
  useEffect(() => setHoraInicio(inicioServer ?? ""), [inicioServer]);
  useEffect(() => setHoraFin(finServer ?? ""), [finServer]);

  const grouped = useMemo(() => {
    const map = new Map<Seccion, ProgramExerciseCard[]>();
    for (const ex of data?.exercises ?? []) {
      const arr = map.get(ex.seccion) ?? [];
      arr.push(ex);
      map.set(ex.seccion, arr);
    }
    return SECCION_ORDER.filter((s) => map.has(s)).map((s) => [s, map.get(s)!] as const);
  }, [data]);

  const progreso = useMemo(() => {
    const exs = data?.exercises ?? [];
    const total = exs.reduce((a, e) => a + e.n_series, 0);
    const hechas = exs.reduce((a, e) => a + e.n_series_hechas, 0);
    return { total, hechas };
  }, [data]);

  function patchDay(patch: Parameters<typeof api.updateProgramDay>[1]) {
    void api
      .updateProgramDay(dayId, patch)
      .then(() => mutate())
      .catch(() => {});
  }

  if (!valid) return <p style={{ color: "var(--danger)" }}>día inválido</p>;
  if (error) return <p style={{ color: "var(--danger)" }}>{(error as Error).message}</p>;
  if (!data) return <p className="muted">Cargando…</p>;

  return (
    <div>
      <div className="prog-nav">
        <button
          className="prog-back"
          onClick={() => ir(rutas.semana(data.week_id), "atras")}
          aria-label="Volver a la semana"
        >
          <IconBack width={18} height={18} />
        </button>
        <span className="prog-crumb">
          Semana <b>{data.semana}</b>
          {data.nombre_semana ? <> · {data.nombre_semana}</> : null}
        </span>
      </div>

      <h2 className="prog-title">
        Día {data.dia}
        {data.tipo ? (
          <span
            className={`pill ${data.tipo === "A" || data.tipo === "B" ? data.tipo : ""}`}
            style={{ marginLeft: 12, verticalAlign: "middle" }}
          >
            {data.tipo === "A" || data.tipo === "B" ? `Opción ${data.tipo}` : data.tipo}
          </span>
        ) : null}
        {data.titulo ? <span className="sub">{data.titulo}</span> : null}
      </h2>

      {/* Fecha y horarios de sesión */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="session-meta-grid">
          <label className="session-meta-field">
            <span className="session-meta-label">Fecha</span>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              onBlur={() => {
                // Solo si cambió: pasar por el campo sin tocarlo no guarda nada.
                if ((fecha || null) !== data.fecha) patchDay({ fecha: fecha || null });
              }}
            />
          </label>
          <label className="session-meta-field">
            <span className="session-meta-label">Inicio</span>
            <input
              type="time"
              value={horaInicio}
              onChange={(e) => setHoraInicio(e.target.value)}
              onBlur={() => {
                if ((horaInicio || null) !== inicioServer) patchDay({ hora_inicio: horaInicio || null });
              }}
            />
          </label>
          <label className="session-meta-field">
            <span className="session-meta-label">Fin</span>
            <input
              type="time"
              value={horaFin}
              onChange={(e) => setHoraFin(e.target.value)}
              onBlur={() => {
                if ((horaFin || null) !== finServer) patchDay({ hora_fin: horaFin || null });
              }}
            />
          </label>
        </div>
        <button
          className="btn secondary"
          style={{ marginTop: 14 }}
          onClick={() => {
            abrir("trac", data.fecha ?? hoyLocal());
          }}
        >
          Trac
        </button>
      </div>

      {data.warmup ? (
        <div className="panel" style={{ marginBottom: 18 }}>
          <h3 style={{ marginTop: 0 }}>Warm-up</h3>
          <Expandable>
            <CoachNotes text={data.warmup} />
          </Expandable>
        </div>
      ) : null}

      {data.notas ? (
        <div className="panel" style={{ marginBottom: 18 }}>
          <h3 style={{ marginTop: 0 }}>Notas del coach</h3>
          <Expandable>
            <CoachNotes text={data.notas} />
          </Expandable>
        </div>
      ) : null}

      {grouped.map(([sec, items]) => (
        <section key={sec}>
          <h3 className={`sec-label ${sec === "main" ? "main" : ""}`}>{SECCION_LABEL[sec]}</h3>
          <div className="card-grid">
            {items.map((ex) => {
              const pct = ex.n_series ? ex.n_series_hechas / ex.n_series : 0;
              const complete = ex.n_series > 0 && ex.n_series_hechas === ex.n_series;
              return (
                <button
                  key={ex.id}
                  className={`tile ${complete ? "complete" : ""}`}
                  onClick={() => ir(rutas.ejercicio(dayId, ex.id))}
                >
                  <span className="edge">
                    <span className="fill" style={{ height: `${pct * 100}%` }} />
                  </span>
                  <div className="tile-head">
                    <div className="tile-name">{ex.nombre}</div>
                  </div>
                  <div className="tile-meta">
                    <span className="m">
                      <IconLayers /> {ex.n_series} series
                    </span>
                    {ex.n_series_hechas > 0 ? (
                      <span className="done-chip">{ex.n_series_hechas}/{ex.n_series} hechas</span>
                    ) : null}
                  </div>
                  {ex.reps_text || ex.carga_text || ex.rpe_text ? (
                    <div className="tile-sub">
                      {ex.reps_text ?? "—"} · {ex.carga_text ?? "—"} · RPE {ex.rpe_text ?? "—"}
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>
      ))}

      <div className="panel" style={{ marginTop: 24, marginBottom: 18, display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 180 }}>
          <div className="muted" style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Progreso del día
          </div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700 }}>
            {progreso.hechas} / {progreso.total} series
            {progreso.hechas > 0 ? <span className="done-chip" style={{ marginLeft: 12 }}>✓ entrenado</span> : null}
          </div>
        </div>
      </div>

      <div className="panel">
        <h3 style={{ marginTop: 0 }}>Notas atleta</h3>
        <textarea
          className="notas-atleta"
          value={notasAtleta}
          placeholder="Escribí algo sobre este día…"
          onChange={(e) => setNotasAtleta(e.target.value)}
          onBlur={() => patchDay({ notas_atleta: notasAtleta || null })}
          rows={4}
        />
      </div>
    </div>
  );
}
