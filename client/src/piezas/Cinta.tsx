// Cinta métrica con la aguja en la medida actual y una marca en la anterior. Decorativa: la
// medida y su cambio están escritos arriba.
import type { CSSProperties } from "react";

const PX = 30; // por centímetro
const CM = 16; // a cada lado

export function Cinta({ cm, anterior }: { cm: number; anterior: number | null }) {
  const centro = Math.round(cm);
  const medios = Array.from({ length: CM * 4 + 1 }, (_, i) => centro - CM + i / 2).filter((v) => v >= 0);
  const x = (v: number) => (v - centro) * PX;
  return (
    <div className="cinta" aria-hidden="true">
      <div
        className="cinta__tira"
        style={{ "--x": `${-x(cm)}px`, "--desde": `${-x(anterior ?? cm)}px` } as CSSProperties}
      >
        {medios.map((v) => (
          <i key={v} className={Number.isInteger(v) ? "entero" : undefined} style={{ left: x(v) }}>
            {Number.isInteger(v) ? <b>{v}</b> : null}
          </i>
        ))}
        {anterior != null && anterior !== cm ? (
          <span className="cinta__anterior" style={{ left: x(anterior) }} />
        ) : null}
      </div>
      <span className="cinta__aguja" />
    </div>
  );
}
