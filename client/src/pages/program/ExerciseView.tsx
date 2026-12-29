import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { IconBack, IconCloudCheck, IconCloudSync } from "../../components/icons";
import { CoachNotes } from "../../components/CoachNotes";
import { Expandable } from "../../components/Expandable";
import { E1rmValor } from "../../components/E1rmValor";
import { useEjercicio } from "../../registro/lecturas";
import { guardarSerie, type Cambios } from "../../registro/registro";
import type { EjercicioVisto, SerieVista } from "../../registro/superponer";
import { rutas } from "../../marco/rutas";
import { useIr } from "../../marco/transicion";

type Tab = "objetivo" | "real";

// Campo numérico de una serie: avisa el valor al salir del campo.
function SetCell({
  value,
  placeholder,
  onCommit,
  ariaLabel,
}: {
  value: number | null;
  placeholder: string;
  onCommit: (v: number | null) => void;
  ariaLabel: string;
}) {
  const [draft, setDraft] = useState(value == null ? "" : String(value));
  useEffect(() => {
    setDraft(value == null ? "" : String(value));
  }, [value]);

  function handleBlur() {
    const trimmed = draft.trim();
    const next = trimmed === "" ? null : Number(trimmed.replace(",", "."));
    const normalized = next != null && Number.isFinite(next) ? next : null;
    if (normalized !== value) onCommit(normalized);
  }

  return (
    <input
      inputMode="decimal"
      aria-label={ariaLabel}
      className=""
      placeholder={placeholder}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={handleBlur}
    />
  );
}

// Dónde está lo cargado: en el server o todavía solo en el teléfono.
function EstadoGuardado({ enTelefono }: { enTelefono: boolean }) {
  return enTelefono ? (
    <span className="sync-status sync-saving" role="status">
      <IconCloudSync width={20} height={20} /> En el teléfono
    </span>
  ) : (
    <span className="sync-status sync-ok" role="status">
      <IconCloudCheck width={20} height={20} /> Guardado
    </span>
  );
}

export function ExerciseView() {
  const { dayId: dayIdParam, exerciseId: exerciseIdParam } = useParams();
  const dayId = Number(dayIdParam);
  const ir = useIr();
  const { data, error } = useEjercicio(Number(exerciseIdParam));
  const [tab, setTab] = useState<Tab>("real");

  function guardar(s: SerieVista, cambios: Cambios) {
    if (!data) return;
    guardarSerie(
      {
        set_id: s.id,
        exercise_id: data.id,
        day_id: data.day_id,
        week_id: data.week_id,
        ejercicio: data.nombre,
        n_serie: s.n_serie,
      },
      { real_peso: s.real_peso, real_reps: s.real_reps, real_rpe: s.real_rpe },
      cambios
    );
  }

  const stats = useMemo(() => {
    if (!data) return { e1rm: 0, tonelaje: 0 };
    let e1rm = 0;
    let tonelaje = 0;
    for (const s of data.sets) {
      // Solo confianza alta: una serie técnica (RPE < 7) se ve marcada en la tabla, pero no
      // es "el mejor" (mismo criterio que /stats y el coach, ADR 0002).
      if (s.e1rm != null && s.e1rm_confianza === "alta" && s.e1rm > e1rm) e1rm = s.e1rm;
      if (s.tonelaje != null) tonelaje += s.tonelaje;
    }
    return { e1rm: Math.round(e1rm * 10) / 10, tonelaje: Math.round(tonelaje) };
  }, [data]);

  if (error && !data) return <p style={{ color: "var(--danger)" }}>{(error as Error).message}</p>;
  if (!data) return <p className="muted">Cargando…</p>;

  return (
    <div>
      <div className="prog-nav">
        <button
          className="prog-back"
          onClick={() => ir(rutas.dia(Number(dayId)), "atras")}
          aria-label="Volver al día"
        >
          <IconBack width={18} height={18} />
        </button>
        <span className="prog-crumb">
          Día <b>{data.dia}</b> · serie por serie
        </span>
        <EstadoGuardado enTelefono={data.sets.some((s) => s.en_telefono)} />
      </div>

      <h2 className="prog-title">{data.nombre}</h2>

      <div className="panel" style={{ marginBottom: 18 }}>
        <h3 style={{ marginTop: 0 }}>Notas del coach</h3>
        {data.notas ? (
          <Expandable>
            <CoachNotes text={data.notas} />
          </Expandable>
        ) : (
          <p className="muted" style={{ margin: 0 }}>Sin notas.</p>
        )}
      </div>

      <div className="panel">
        <div className="seg" role="tablist" aria-label="Objetivo o real">
          <button
            role="tab"
            aria-selected={tab === "objetivo"}
            className={tab === "objetivo" ? "active" : ""}
            onClick={() => setTab("objetivo")}
          >
            Objetivo
          </button>
          <button
            role="tab"
            aria-selected={tab === "real"}
            className={tab === "real" ? "active" : ""}
            onClick={() => setTab("real")}
          >
            Real
          </button>
        </div>

        {tab === "objetivo" ? (
          <ObjetivoGrid data={data} />
        ) : (
          <RealGrid data={data} onPatch={guardar} />
        )}
      </div>

      <h3 className="sec-label main">Estadísticas</h3>
      <div className="mini-stats">
        <div className="ms">
          <div className="k">e1RM (mejor)</div>
          <div className="v">
            {stats.e1rm ? <>{stats.e1rm} <span className="u">kg</span></> : "—"}
          </div>
        </div>
        <div className="ms">
          <div className="k">Tonelaje real</div>
          <div className="v">
            {stats.tonelaje || 0} <span className="u">kg</span>
          </div>
        </div>
        <div className="ms">
          <div className="k">Objetivo</div>
          <div className="v" style={{ fontSize: 18 }}>
            {data.reps_text ?? "—"} · {data.carga_text ?? "—"} · RPE {data.rpe_text ?? "—"}
          </div>
        </div>
      </div>
    </div>
  );
}

function ObjetivoGrid({ data }: { data: EjercicioVisto }) {
  return (
    <div className="sets-table sets-table--objetivo" role="table" aria-label="Objetivo por serie">
      <div className="sh">#</div>
      <div className="sh">Reps</div>
      <div className="sh">RPE</div>
      <div className="sh">Carga sugerida</div>
      {data.sets.map((s) => (
        <Row key={s.id}>
          <div className="serie-n">{s.n_serie}</div>
          <Campo k="Reps">
            <div className="target-cell">{s.target_reps ?? data.reps_text ?? "—"}</div>
          </Campo>
          <Campo k="RPE">
            <div className="target-cell">{s.target_rpe ?? "—"}</div>
          </Campo>
          <Campo k="Carga">
            <div className="target-cell">
              {s.target_peso != null ? `${s.target_peso} kg` : data.carga_text ?? "—"}
            </div>
          </Campo>
        </Row>
      ))}
    </div>
  );
}

function RealGrid({
  data,
  onPatch,
}: {
  data: EjercicioVisto;
  onPatch: (s: SerieVista, cambios: Cambios) => void;
}) {
  return (
    <div className="sets-table sets-table--no-ok" aria-label="Real por serie">
      <div className="sh">#</div>
      <div className="sh">Peso</div>
      <div className="sh">Reps</div>
      <div className="sh">RPE</div>
      <div className="sh">e1RM</div>
      <div className="sh">Obj.</div>
      {data.sets.map((s) => (
        <Row key={s.id}>
          <div className="serie-n">{s.n_serie}</div>
          <Campo k="Peso">
            <SetCell
              value={s.real_peso}
              placeholder="kg"
              ariaLabel={`Peso serie ${s.n_serie}`}
              onCommit={(v) => onPatch(s, { real_peso: v })}
            />
          </Campo>
          <Campo k="Reps">
            <SetCell
              value={s.real_reps}
              placeholder="reps"
              ariaLabel={`Reps serie ${s.n_serie}`}
              onCommit={(v) => onPatch(s, { real_reps: v })}
            />
          </Campo>
          <Campo k="RPE">
            <SetCell
              value={s.real_rpe}
              placeholder="rpe"
              ariaLabel={`RPE serie ${s.n_serie}`}
              onCommit={(v) => onPatch(s, { real_rpe: v })}
            />
          </Campo>
          <div className="e1rm-cell" aria-label={`e1RM serie ${s.n_serie}`}>
            <span className="e1rm-cell-k">e1RM</span>
            {s.en_telefono ? (
              <span className="e1rm e1rm--motivo">al enviar</span>
            ) : (
              <E1rmValor e1rm={s.e1rm} confianza={s.e1rm_confianza} serie={s} />
            )}
          </div>
          <div className="target-cell" title="objetivo">
            {data.reps_text ?? "—"}×@{data.rpe_text ?? "—"}
          </div>
        </Row>
      ))}
    </div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="set-row">{children}</div>;
}

// Celda con su etiqueta. En desktop se aplana (display: contents) y el header de columnas
// hace de etiqueta; en mobile, donde no hay header, la etiqueta queda arriba del valor.
function Campo({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="set-field">
      <span className="set-field-k" aria-hidden="true">{k}</span>
      {children}
    </div>
  );
}
