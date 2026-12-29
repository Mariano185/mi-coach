import useSWR from "swr";
import { colorDeBasico } from "../../basicos";
import { hace } from "../../fecha";
import { mejoresPorSesion } from "../../historial";
import { useHoja } from "../../hojas/useHoja";
import { num } from "../../numero";
import { LineaChica } from "../../piezas/Linea";
import { swrKeys } from "../../swr";
import type { BasicE1rm, ProgresionEjercicio } from "../../types";

const EN_LA_TARJETA = 12; // sesiones; el resto está en el historial

export function Basicos({ basicos }: { basicos: BasicE1rm[] }) {
  if (basicos.length === 0) return null;
  return (
    <section className="basicos">
      <h2>e1RM de los básicos</h2>
      <ul>
        {basicos.map((b) => (
          <li key={b.exercise_id} style={{ "--color": colorDeBasico(b.nombre) } as React.CSSProperties}>
            {b.mejor_e1rm == null ? (
              <div className="basico">
                <span className="basico__nombre">{b.nombre}</span>
                <span className="basico__mejor">Sin datos. Cargá una serie a RPE 7 o más para ver tu e1RM.</span>
              </div>
            ) : (
              <Tarjeta basico={b} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tarjeta({ basico: b }: { basico: BasicE1rm }) {
  const { abrir } = useHoja();
  const { data } = useSWR<ProgresionEjercicio>(swrKeys.progresion(b.exercise_id));
  return (
    <button
      type="button"
      className="basico"
      aria-haspopup="dialog"
      onClick={() => abrir("basico", b.exercise_id)}
    >
      <span className="basico__nombre">{b.nombre}</span>
      <b className="basico__kg">
        {num(b.actual_e1rm, 1)} <small>kg</small>
      </b>
      <span className="basico__mejor">
        {b.actual_e1rm === b.mejor_e1rm
          ? // La fecha es la de la mejor marca, no la de la última sesión.
            `Tu mejor marca, ${hace(b.mejor_fecha!)}`
          : `Mejor: ${num(b.mejor_e1rm, 1)} kg, ${hace(b.mejor_fecha!)}`}
      </span>
      {data ? (
        <LineaChica puntos={mejoresPorSesion(data).slice(-EN_LA_TARJETA)} color="var(--color)" />
      ) : null}
    </button>
  );
}
