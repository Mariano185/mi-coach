import { colorDeBasico } from "../../basicos";
import { hace } from "../../fecha";
import { useHoja } from "../../hojas/useHoja";
import { num } from "../../numero";
import { LineaChica } from "../../piezas/Linea";
import type { BasicE1rm } from "../../types";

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
  // Una lectura guardada por una versión anterior de la app no las trae.
  const puntos = (b.ultimas_sesiones ?? []).map(({ fecha, e1rm }) => ({ fecha, y: e1rm }));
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
      <LineaChica puntos={puntos} color="var(--color)" />
    </button>
  );
}
