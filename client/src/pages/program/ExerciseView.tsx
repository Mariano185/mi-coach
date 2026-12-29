import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../../api";
import type { ProgramExerciseDetail, ProgramSet } from "../../types";
import { IconBack, IconCloudCheck, IconCloudOff, IconCloudSync } from "../../components/icons";
import { CoachNotes } from "../../components/CoachNotes";
import { Expandable } from "../../components/Expandable";
import { E1rmValor } from "../../components/E1rmValor";
import { rutas } from "../../marco/rutas";
import { useIr } from "../../marco/transicion";

type Tab = "objetivo" | "real";
type SyncState = "synced" | "saving" | "error";

const DEBOUNCE_MS = 2000;

// Campo numérico de una serie: avisa cambios via onChange (sin guardado propio).
function SetCell({
  value,
  placeholder,
  onCommit,
  onDirty,
  onBlur: onBlurExtra,
  ariaLabel,
}: {
  value: number | null;
  placeholder: string;
  onCommit: (v: number | null) => void;
  onDirty: () => void;
  onBlur?: () => void;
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
    onBlurExtra?.();
  }

  return (
    <input
      inputMode="decimal"
      aria-label={ariaLabel}
      className=""
      placeholder={placeholder}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        onDirty();
      }}
      onBlur={handleBlur}
    />
  );
}

// Indicador de sync arriba a la derecha.
function SyncStatus({ state, onFlush }: { state: SyncState; onFlush: () => void }) {
  const canClick = state === "error";
  if (state === "synced") {
    return (
      <span className="sync-status sync-ok" aria-label="Guardado">
        <IconCloudCheck width={20} height={20} />
      </span>
    );
  }
  if (state === "saving") {
    return (
      <span className="sync-status sync-saving" aria-label="Guardando…">
        <IconCloudSync width={20} height={20} />
      </span>
    );
  }
  return (
    <button
      className="sync-status sync-error"
      aria-label="Error al guardar — tap para reintentar"
      onClick={canClick ? onFlush : undefined}
    >
      <IconCloudOff width={20} height={20} />
    </button>
  );
}

export function ExerciseView() {
  const { exerciseId: exerciseIdParam } = useParams();
  const exerciseId = Number(exerciseIdParam);
  const { dayId: dayIdParam } = useParams();
  const dayId = Number(dayIdParam);
  const ir = useIr();
  const [data, setData] = useState<ProgramExerciseDetail | null>(null);
  const [tab, setTab] = useState<Tab>("real");
  const [err, setErr] = useState("");
  const [syncState, setSyncState] = useState<SyncState>("synced");

  // Cola de patches pendientes: setId → campos a enviar.
  const pending = useRef<Map<number, Partial<Record<"real_peso" | "real_reps" | "real_rpe", number | null>>>>(new Map());
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushingRef = useRef(false);

  useEffect(() => {
    if (!Number.isInteger(exerciseId)) {
      setErr("ejercicio inválido");
      return;
    }
    api.getProgramExercise(exerciseId).then(setData).catch((e) => setErr(e.message));
  }, [exerciseId]);

  const flush = useCallback(async () => {
    if (flushingRef.current || pending.current.size === 0) return;
    flushingRef.current = true;
    setSyncState("saving");

    const snapshot = new Map(pending.current);
    pending.current.clear();

    try {
      const updates = await Promise.all(
        [...snapshot.entries()].map(([setId, patch]) =>
          api.updateProgramSet(setId, patch)
        )
      );
      // Actualizar state con las respuestas reales del server.
      setData((prev) =>
        prev
          ? {
              ...prev,
              sets: prev.sets.map((s) => {
                const updated = updates.find((u) => u.id === s.id);
                return updated ?? s;
              }),
            }
          : prev
      );
      setSyncState("synced");
    } catch (e) {
      // Devolver los patches fallidos a la cola para que el usuario pueda reintentar.
      for (const [k, v] of snapshot) {
        if (!pending.current.has(k)) pending.current.set(k, v);
      }
      setErr((e as Error).message);
      setSyncState("error");
    } finally {
      flushingRef.current = false;
    }
  }, []);

  // Flush al desmontar (usuario navega fuera sin esperar el debounce).
  useEffect(() => {
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      if (pending.current.size > 0) void flush();
    };
  }, [flush]);

  // Marca nube amarilla mientras el usuario está tipeando (antes de commitear).
  function onDirty() {
    if (syncState === "synced") setSyncState("saving");
  }

  // Registra un cambio committeado (onBlur del campo): merge en la cola y debounce.
  function schedulePatch(
    set: ProgramSet,
    patch: Partial<Record<"real_peso" | "real_reps" | "real_rpe", number | null>>
  ) {
    if (Object.keys(patch).length === 0) return; // llamada de onDirty, ignorar

    // Actualización optimista inmediata.
    setData((prev) =>
      prev
        ? { ...prev, sets: prev.sets.map((s) => (s.id === set.id ? { ...s, ...patch } : s)) }
        : prev
    );

    // Merge en pendientes.
    const current = pending.current.get(set.id) ?? {};
    pending.current.set(set.id, { ...current, ...patch });
    setSyncState("saving");

    // Debounce: resetear timer.
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
  }

  // Cuando el usuario sale de un campo (blur): flush inmediato para no perder datos.
  function onBlurFlush() {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    void flush();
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

  if (err && !data) return <p style={{ color: "var(--danger)" }}>{err}</p>;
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
        <SyncStatus state={syncState} onFlush={() => void flush()} />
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
          <RealGrid
            data={data}
            onPatch={schedulePatch}
            onDirty={onDirty}
            onBlurFlush={onBlurFlush}
          />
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

function ObjetivoGrid({ data }: { data: ProgramExerciseDetail }) {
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
  onDirty,
  onBlurFlush,
}: {
  data: ProgramExerciseDetail;
  onPatch: (s: ProgramSet, p: Partial<Record<"real_peso" | "real_reps" | "real_rpe", number | null>>) => void;
  onDirty: () => void;
  onBlurFlush: () => void;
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
              onDirty={onDirty}
              onBlur={onBlurFlush}
            />
          </Campo>
          <Campo k="Reps">
            <SetCell
              value={s.real_reps}
              placeholder="reps"
              ariaLabel={`Reps serie ${s.n_serie}`}
              onCommit={(v) => onPatch(s, { real_reps: v })}
              onDirty={onDirty}
              onBlur={onBlurFlush}
            />
          </Campo>
          <Campo k="RPE">
            <SetCell
              value={s.real_rpe}
              placeholder="rpe"
              ariaLabel={`RPE serie ${s.n_serie}`}
              onCommit={(v) => onPatch(s, { real_rpe: v })}
              onDirty={onDirty}
              onBlur={onBlurFlush}
            />
          </Campo>
          <div className="e1rm-cell" aria-label={`e1RM serie ${s.n_serie}`}>
            <span className="e1rm-cell-k">e1RM</span>
            <E1rmValor e1rm={s.e1rm} confianza={s.e1rm_confianza} serie={s} />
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
