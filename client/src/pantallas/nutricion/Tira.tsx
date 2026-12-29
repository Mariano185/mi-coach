import { useLayoutEffect, useRef } from "react";
import { fechaLarga } from "../../fecha";
import { num } from "../../numero";
import type { NutricionRangoDia } from "../../types";

const INICIALES = ["D", "L", "M", "M", "J", "V", "S"];
const TECHO = 1.15; // de la columna, en veces el objetivo

/** Las últimas semanas de un vistazo: cuánto se comió cada día contra su objetivo. */
export function Tira({
  fechas,
  porFecha,
  elegida,
  onElegir,
}: {
  fechas: string[];
  porFecha: Map<string, NutricionRangoDia>;
  elegida: string;
  onElegir: (fecha: string) => void;
}) {
  const tira = useRef<HTMLDivElement>(null);
  // Arranca con el día elegido a la vista; si no está en la tira, en lo más nuevo.
  useLayoutEffect(() => {
    const caja = tira.current;
    if (!caja) return;
    const dia = caja.querySelector('[aria-pressed="true"]')?.getBoundingClientRect();
    caja.scrollLeft = dia
      ? dia.left + dia.width / 2 - caja.getBoundingClientRect().left - caja.clientWidth / 2
      : caja.scrollWidth;
  }, []);

  return (
    <div ref={tira} className="tira-dias" role="group" aria-label="Elegir día">
      {fechas.map((fecha) => {
        const dia = porFecha.get(fecha);
        const ingesta = dia?.ingesta;
        const kcal = dia?.objetivo?.kcal;
        const pasado = ingesta != null && kcal != null && ingesta.kcal > kcal;
        const texto = !dia
          ? ""
          : !ingesta
            ? ": no cargado"
            : `: ${num(ingesta.kcal)} kcal${pasado ? ", pasado del objetivo" : ""}`;
        return (
          <button
            key={fecha}
            type="button"
            className={`${dia && !ingesta ? "falta" : ""}${pasado ? " pasado" : ""}`}
            aria-pressed={fecha === elegida}
            aria-label={fechaLarga(fecha) + texto}
            onClick={() => onElegir(fecha)}
          >
            <span className="tira-dias__signo">{pasado ? "+" : ""}</span>
            <span className="tira-dias__columna">
              {ingesta ? (
                <i
                  style={
                    {
                      "--parte": kcal ? Math.min(ingesta.kcal / kcal, TECHO) / TECHO : 1 / TECHO,
                    } as React.CSSProperties
                  }
                />
              ) : null}
            </span>
            <em>{INICIALES[new Date(`${fecha}T12:00:00`).getDay()]}</em>
            <b>{Number(fecha.slice(8))}</b>
          </button>
        );
      })}
    </div>
  );
}
