import { colorDeBasico } from "../../basicos";
import { hace } from "../../fecha";
import { num } from "../../numero";
import type { BasicE1rm } from "../../types";

export function Basicos({ basicos }: { basicos: BasicE1rm[] }) {
  if (basicos.length === 0) return null;
  return (
    <section className="basicos">
      <h2>e1RM de los básicos</h2>
      <ul>
        {basicos.map((b) => (
          <li
            key={b.exercise_id}
            className="basico"
            style={{ "--color": colorDeBasico(b.nombre) } as React.CSSProperties}
          >
            <span className="basico__nombre">{b.nombre}</span>
            {b.mejor_e1rm == null ? (
              <p className="tenue">Sin datos. Cargá una serie con su RPE para ver tu e1RM.</p>
            ) : (
              <>
                <b className="basico__kg">
                  {num(b.actual_e1rm, 1)} <small>kg</small>
                </b>
                <p className="tenue">
                  {b.actual_e1rm === b.mejor_e1rm
                    ? // La fecha es la de la mejor marca, no la de la última sesión.
                      `Tu mejor marca, ${hace(b.mejor_fecha!)}`
                    : `Mejor: ${num(b.mejor_e1rm, 1)} kg, ${hace(b.mejor_fecha!)}`}
                </p>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
