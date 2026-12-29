import useSWR from "swr";
import { ErrorHttp } from "../api";
import { colorDeBasico } from "../basicos";
import { fechaCorta, hace } from "../fecha";
import { indiceDelMejor, mejoresPorSesion, type SesionConE1rm } from "../historial";
import { num } from "../numero";
import { Linea } from "../piezas/Linea";
import { swrKeys } from "../swr";
import type { ProgresionEjercicio, ProgresionEjercicioSerie, Stats } from "../types";
import { Hoja } from "./Hoja";

const textoSerie = (s: ProgresionEjercicioSerie) => `${num(s.peso_kg)} kg × ${s.reps} a RPE ${num(s.rpe)}`;

export function HojaBasico({ id, onCerrar }: { id: number; onCerrar: () => void }) {
  // keepPreviousData: false (pisa el global): nunca mostrar el historial de otro básico.
  const { data, error, mutate } = useSWR<ProgresionEjercicio>(
    Number.isInteger(id) ? swrKeys.progresion(id) : null,
    { keepPreviousData: false }
  );
  const { data: stats } = useSWR<Stats>(swrKeys.stats());
  const basico = stats?.basicos.find((b) => b.exercise_id === id);
  const puntos = data ? mejoresPorSesion(data) : [];
  const noExiste = !Number.isInteger(id) || (error instanceof ErrorHttp && error.status === 404);

  return (
    <Hoja titulo={data?.ejercicio.nombre ?? basico?.nombre ?? "e1RM"} onCerrar={onCerrar}>
      {noExiste ? (
        <p>Ese ejercicio no está en la lista.</p>
      ) : data ? (
        puntos.length > 0 ? (
          <Historial
            puntos={puntos}
            color={colorDeBasico(data.ejercicio.nombre)}
            actual={basico?.actual_e1rm ?? null}
          />
        ) : (
          <p>Todavía no hay series a RPE 7 o más. Con la primera vas a ver tu e1RM acá.</p>
        )
      ) : error ? (
        <div className="sin-leer" role="alert">
          <p>No se pudo leer el historial. Hace falta conexión.</p>
          <button type="button" className="boton boton--secundario" onClick={() => void mutate()}>
            Reintentar
          </button>
        </div>
      ) : (
        <p className="tenue" role="status">
          Cargando…
        </p>
      )}
    </Hoja>
  );
}

function Historial({
  puntos,
  color,
  actual,
}: {
  puntos: SesionConE1rm[];
  color: string;
  actual: number | null;
}) {
  const iMejor = indiceDelMejor(puntos);
  const mejor = puntos[iMejor];
  return (
    <>
      <dl className="datos">
        {actual != null ? (
          <div>
            <dt>Actual, últimas 3 sesiones</dt>
            <dd>
              {num(actual, 1)}<small>kg</small>
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Mejor histórico, {hace(mejor.fecha)}</dt>
          <dd>
            {num(mejor.y, 1)}<small>kg</small>
          </dd>
        </div>
      </dl>
      <Linea
        puntos={puntos}
        color={color}
        etiqueta="e1RM por sesión"
        marca={{ indice: iMejor, texto: "Mejor" }}
        detalle={(p, i) => (
          <>
            <b>{num(p.y, 1)} kg</b>
            <span>{textoSerie(p.serie)}</span>
            <span>
              {fechaCorta(p.fecha)}
              {i === iMejor ? ", tu mejor marca" : ""}
            </span>
          </>
        )}
        enPalabras={(p, i) =>
          `${fechaCorta(p.fecha)}: ${num(p.y, 1)} kg, ${textoSerie(p.serie)}${i === iMejor ? ", tu mejor marca" : ""}`
        }
      />
      <table className="tabla">
        <caption className="solo-lector">La mejor serie de cada sesión</caption>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Mejor serie</th>
            <th>e1RM</th>
          </tr>
        </thead>
        <tbody>
          {puntos
            .map((p, i) => (
              <tr key={p.fecha}>
                <td>{fechaCorta(p.fecha)}</td>
                <td>{textoSerie(p.serie)}</td>
                <td>
                  <b>{num(p.y, 1)}</b>
                  {i === iMejor ? <span className="historial__mejor">Mejor</span> : null}
                </td>
              </tr>
            ))
            .reverse()}
        </tbody>
      </table>
      <p className="tenue">Solo cuentan las series a RPE 7 o más. El e1RM sale de la tabla RTS.</p>
    </>
  );
}
