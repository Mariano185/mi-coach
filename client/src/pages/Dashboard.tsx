import { useEffect } from "react";
import useSWR, { preload } from "swr";
import type { MesocicloConSemanas, ProgramWeek, ProgramWeekDetail, ProgramDayDetail } from "../types";
import type { Stats } from "../types";
import { swrKeys, swrFetcher } from "../swr";
import { useConnectivity } from "../connectivity";
import { hoyLocal } from "../fecha";
import { useHoja } from "../hojas/useHoja";

const MESOCICLO_STORAGE_KEY = "mi-coach:mesociclo-activo";

// Precalienta el cache del service worker con la semana activa completa
// (días + ejercicios), para que esté disponible offline sin que el usuario
// tenga que acordarse de abrir manualmente cada pantalla antes de ir al gym.
// Solo corre con conexión. Usa preload() (no mutate()): mutate() sin ningún
// useSWR(key) montado en pantalla es un no-op — no dispara el fetch. preload()
// sí lo hace y deja el resultado en el cache global para cuando el componente
// real monte esa key. El fetch real es lo que Workbox intercepta y guarda.
function usePrecalentarCache(): void {
  const { status } = useConnectivity();

  useEffect(() => {
    if (status !== "online") return;
    let cancelled = false;

    async function run() {
      try {
        const mesociclos = await preload<MesocicloConSemanas[]>(swrKeys.mesociclos(), swrFetcher);
        if (cancelled) return;

        const stored = Number(localStorage.getItem(MESOCICLO_STORAGE_KEY));
        const mesocicloId =
          mesociclos.some((m) => m.id === stored) ? stored : mesociclos[0]?.id ?? null;

        const weeks = await preload<ProgramWeek[]>(swrKeys.programWeeks(), swrFetcher);
        if (cancelled) return;

        const weeksActivas =
          mesocicloId == null ? weeks : weeks.filter((w) => w.mesociclo_id === mesocicloId);

        for (const week of weeksActivas) {
          if (cancelled) return;
          const detail = await preload<ProgramWeekDetail>(swrKeys.programWeek(week.id), swrFetcher);
          if (cancelled) continue;

          for (const day of detail.days) {
            if (cancelled) return;
            const dayDetail = await preload<ProgramDayDetail>(swrKeys.programDay(day.id), swrFetcher);
            if (cancelled) continue;

            for (const ex of dayDetail.exercises) {
              if (cancelled) return;
              await preload(swrKeys.programExercise(ex.id), swrFetcher);
            }
          }
        }
      } catch {
        // Si falla a mitad de camino (red se cayó justo ahora), no pasa
        // nada: lo que ya se alcanzó a cachear queda disponible igual.
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [status]);
}

// Recencia legible desde una fecha YYYY-MM-DD, en días de calendario. Se compara contra la
// fecha local de hoy (no contra Date.now()): con el instante actual, a partir del mediodía UTC
// la diferencia se redondeaba a 1 y lo de hoy aparecía como "ayer". Ambas puntas son
// medianoches UTC, así que la resta da días enteros sin efectos de DST.
function hace(fecha: string): string {
  const [y, m, d] = fecha.split("-").map(Number);
  const hoy = new Date();
  const hoyUtc = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const dias = Math.round((hoyUtc - Date.UTC(y, m - 1, d)) / 86_400_000);
  if (dias <= 0) return "hoy";
  if (dias === 1) return "ayer";
  return `hace ${dias} días`;
}

export function Dashboard() {
  const { data: stats, error } = useSWR<Stats>(swrKeys.stats());
  const { abrir } = useHoja();
  usePrecalentarCache();

  if (error) return <div className="panel"><p style={{ color: "var(--danger)" }}>{(error as Error).message}</p></div>;
  if (!stats) return <div className="panel"><p className="muted">Cargando…</p></div>;

  return (
    <div>
      <button
        className="btn ghost solo-telefono"
        style={{ display: "block", marginLeft: "auto", marginBottom: 14 }}
        onClick={() => abrir("ajustes")}
      >
        Ajustes
      </button>
      <div className="panel" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0 }}>¿Cómo llegaste hoy?</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>Cargá fatiga, sueño y motivación del día.</p>
        </div>
        <button className="btn" onClick={() => abrir("trac", hoyLocal())}>Trac</button>
      </div>

      <div className="panel">
        <h2>e1RM por básico</h2>
        {stats.basicos.length === 0 ? (
          <p className="muted">Sin datos</p>
        ) : (
          <div className="stat-cards">
            {stats.basicos.map((b) => (
              <div className={`stat-card${b.mejor_e1rm == null ? " empty" : ""}`} key={b.exercise_id}>
                <div className="name">{b.nombre}</div>
                {b.mejor_e1rm == null ? (
                  <>
                    <div className="big">Sin datos</div>
                    <div className="delta muted">Cargá una serie para ver tu e1RM</div>
                  </>
                ) : (
                  <>
                    <div className="big">{b.actual_e1rm} kg</div>
                    <div className="delta muted">
                      {b.actual_e1rm === b.mejor_e1rm
                        ? // fecha del PR, no de la última sesión: si no, cualquier sesión
                          // dentro de la ventana del "actual" aparecía como PR de ese día
                          `PR actual · ${hace(b.mejor_fecha!)}`
                        : `PR ${b.mejor_e1rm} kg · ${hace(b.mejor_fecha!)}`}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel">
        <h2>e1RM por básico — histórico</h2>
        {stats.basicos.length === 0 ? (
          <p className="muted">Sin datos</p>
        ) : (
          <div className="stat-cards">
            {stats.basicos.map((b) => (
              <div className={`stat-card${b.mejor_e1rm == null ? " empty" : ""}`} key={b.exercise_id}>
                <div className="name">{b.nombre}</div>
                {b.mejor_e1rm == null ? (
                  <>
                    <div className="big">Sin datos</div>
                    <div className="delta muted">Cargá una serie para ver tu e1RM</div>
                  </>
                ) : (
                  <>
                    <div className="big">{b.mejor_e1rm} kg</div>
                    <div className="delta muted">PR · {hace(b.mejor_fecha!)}</div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel">
        <h2>Volumen semanal (series: básicos vs accesorios)</h2>
        {/* Scroll interno con header fijo: la tabla suma una fila por semana y no tiene techo.
            El server la manda ascendente; acá va la más nueva arriba, que es la que se mira. */}
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr><th>Semana (ISO)</th><th>Básicos</th><th>Accesorios</th><th>Total</th></tr>
            </thead>
            <tbody>
              {[...stats.volumen_semanal].reverse().map((v) => (
                <tr key={v.semana}>
                  <td>{v.semana}</td>
                  <td>{v.series_basicos}</td>
                  <td>{v.series_accesorios}</td>
                  <td>{v.series_basicos + v.series_accesorios}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
