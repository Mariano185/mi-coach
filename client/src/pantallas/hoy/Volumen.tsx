import { useState } from "react";
import type { WeeklyVolume } from "../../types";

const EN_EL_GRAFICO = 12; // el resto está en la tabla

/** Series hechas por semana de calendario, básicos y accesorios. */
export function Volumen({ semanas }: { semanas: WeeklyVolume[] }) {
  const [tabla, setTabla] = useState(false);
  return (
    <section className="bloque volumen">
      <div className="titulo-con-accion">
        <h2>Volumen semanal</h2>
        {semanas.length > 0 ? (
          <button type="button" className="chato" onClick={() => setTabla(!tabla)}>
            {tabla ? "Ver gráfico" : "Ver tabla"}
          </button>
        ) : null}
      </div>
      {semanas.length === 0 ? (
        <p className="tenue">Cuando cargues series, acá vas a ver cuántas hiciste por semana.</p>
      ) : tabla ? (
        <Tabla semanas={semanas} />
      ) : (
        <Grafico semanas={semanas.slice(-EN_EL_GRAFICO)} />
      )}
    </section>
  );
}

const total = (s: WeeklyVolume) => s.series_basicos + s.series_accesorios;

function Grafico({ semanas }: { semanas: WeeklyVolume[] }) {
  const [elegida, setElegida] = useState<string | null>(null);
  const actual = semanas.find((s) => s.semana === elegida) ?? semanas[semanas.length - 1];
  const maximo = Math.max(...semanas.map(total));
  return (
    <>
      <p className="tenue">
        <b>{total(actual)} series</b> en la semana {actual.semana}
      </p>
      <div className="columnas" role="group" aria-label="Elegir semana">
        {semanas.map((s, i) => (
          <button
            key={s.semana}
            type="button"
            aria-pressed={s === actual}
            aria-label={`Semana ${s.semana}: ${s.series_basicos} series de básicos y ${s.series_accesorios} de accesorios`}
            onClick={() => setElegida(s.semana)}
            onPointerEnter={(e) => e.pointerType === "mouse" && setElegida(s.semana)}
          >
            <span
              className="columnas__pila"
              style={
                {
                  "--basicos": s.series_basicos / maximo,
                  "--accesorios": s.series_accesorios / maximo,
                  "--i": i,
                } as React.CSSProperties
              }
            >
              <i className="volumen__accesorios" />
              <i className="volumen__basicos" />
            </span>
            <span>{s.semana.slice(5)}</span>
          </button>
        ))}
      </div>
      <p className="leyenda">
        <span>
          <i className="volumen__basicos" />
          Básicos <b>{actual.series_basicos}</b>
        </span>
        <span>
          <i className="volumen__accesorios" />
          Accesorios <b>{actual.series_accesorios}</b>
        </span>
      </p>
    </>
  );
}

function Tabla({ semanas }: { semanas: WeeklyVolume[] }) {
  return (
    // Se desplaza sola: suma una fila por semana y no tiene techo. La más nueva va arriba.
    <div className="tabla-caja" tabIndex={0} role="region" aria-label="Volumen por semana">
      <table className="tabla">
        <thead>
          <tr>
            <th>Semana (ISO)</th>
            <th>Básicos</th>
            <th>Accesorios</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {[...semanas].reverse().map((s) => (
            <tr key={s.semana}>
              <td>{s.semana}</td>
              <td>{s.series_basicos}</td>
              <td>{s.series_accesorios}</td>
              <td>{total(s)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
