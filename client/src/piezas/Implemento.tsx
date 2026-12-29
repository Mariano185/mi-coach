// La carga dibujada. Es decorativa: el peso está siempre escrito al lado, y los discos, para el lector de pantalla.
import type { CSSProperties } from "react";
import { acotar, num } from "../numero";
import type { Disco } from "./discos";

const ASPECTO: Record<Disco, { alto: number; ancho: number; color: string }> = {
  20: { alto: 1, ancho: 22, color: "var(--disco-20)" },
  15: { alto: 0.89, ancho: 19, color: "var(--disco-15)" },
  10: { alto: 0.73, ancho: 16, color: "var(--disco-10)" },
  5: { alto: 0.52, ancho: 13, color: "var(--disco-5)" },
  2.5: { alto: 0.43, ancho: 11, color: "var(--disco-2-5)" },
};

/** Una punta de la barra; el resto sale de la pantalla. */
export function Barra({ lado }: { lado: Disco[] }) {
  const repetidos = new Map<Disco, number>();
  return (
    <div className="barra" aria-hidden="true">
      <span className="barra__eje" />
      <span className="barra__tope" />
      <span className="barra__manga">
        {lado.map((d, i) => {
          const n = (repetidos.get(d) ?? 0) + 1;
          repetidos.set(d, n);
          const { alto, ancho, color } = ASPECTO[d];
          // La clave es "el segundo de 20": al sumar un disco entra ese solo y los demás quedan.
          return (
            <span
              key={`${d}-${n}`}
              className="disco"
              style={{ "--w": ancho, "--h": alto, "--c": color, "--i": i } as CSSProperties}
            >
              <i />
            </span>
          );
        })}
        <span className="barra__cierre" />
      </span>
    </div>
  );
}

/** Las cabezas crecen con el peso. */
export function Mancuerna({ kg }: { kg: number }) {
  const cabeza = (
    <span className="mancuerna__cabeza">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
  return (
    <div
      className="mancuerna"
      aria-hidden="true"
      style={{ "--escala": 0.42 + acotar(kg / 45, 0, 1) * 0.58 } as CSSProperties}
    >
      {cabeza}
      <span className="mancuerna__mango" />
      {cabeza}
    </div>
  );
}

const PLACAS = 14;

/** Pila de polea o máquina: prendidas, las placas que se levantan. */
export function Pila({ kg, max }: { kg: number; max: number }) {
  const hasta = acotar(Math.round((kg / max) * PLACAS), kg > 0 ? 1 : 0, PLACAS);
  return (
    <div className="pila" aria-hidden="true">
      {Array.from({ length: PLACAS }, (_, i) => (
        <span key={i} className={i < hasta ? "prendida" : undefined}>
          {i === hasta - 1 ? <i /> : null}
        </span>
      ))}
    </div>
  );
}

/** Peso corporal: el disco que se cuelga, si hay. */
export function Lastre({ kg }: { kg: number }) {
  return (
    <div className="lastre" aria-hidden="true">
      {kg > 0 ? (
        <span className="lastre__disco">
          <b>{num(kg)}</b>
        </span>
      ) : (
        <span>Peso corporal</span>
      )}
    </div>
  );
}
