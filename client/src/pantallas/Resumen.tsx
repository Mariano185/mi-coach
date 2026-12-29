import { useParams } from "react-router-dom";
import useSWR from "swr";
import { rutas } from "../marco/rutas";
import { Enlace } from "../marco/transicion";
import { num } from "../numero";
import { Focos } from "../piezas/Focos";
import { NotasAtleta } from "../piezas/NotasAtleta";
import { SinDatos } from "../piezas/SinDatos";
import { useDia } from "../registro/lecturas";
import { useRegistro } from "../registro/registro";
import { swrKeys } from "../swr";
import type { ResumenDia } from "../types";

/** Cierre de la sesión. */
export function Resumen() {
  const id = Number(useParams().dayId);
  const { data: dia, error, mutate } = useDia(id);
  const { data } = useSWR<ResumenDia>(Number.isInteger(id) ? swrKeys.programResumen(id) : null);
  const sinEnviar = useRegistro().pendientes.some((p) => p.day_id === id);
  if (!dia) return <SinDatos error={error} reintentar={() => void mutate()} />;

  // Las cuentas las hace el server: con series todavía en el teléfono darían de menos.
  const resumen = data?.day_id === id && !sinEnviar ? data : undefined;
  const total = dia.exercises.reduce((n, e) => n + e.n_series, 0);
  const hechas = dia.exercises.reduce((n, e) => n + e.n_series_hechas, 0);
  const completo = total > 0 && hechas === total;
  const nombre = dia.titulo ?? `Día ${dia.dia}`;

  return (
    <div className="tarima resumen">
      {/* Tres luces es levantamiento válido; a medias, se prenden según lo hecho. */}
      <Focos prendidos={completo ? 3 : hechas > 0 ? Math.min(2, Math.ceil((hechas / total) * 3)) : 0} />
      <div>
        <h1>{completo ? "Tres blancas" : hechas > 0 ? "Día a medias" : "Día sin empezar"}</h1>
        <p>{completo ? `Completaste ${nombre}.` : `Hiciste ${hechas} de ${total} series de ${nombre}.`}</p>
      </div>

      <dl className="resumen__cifras">
        <div>
          <dt>Movidos</dt>
          <dd>
            {resumen ? num(resumen.tonelaje, 0) : "—"}
            <small>kg</small>
          </dd>
        </div>
        <div>
          <dt>Series</dt>
          <dd>
            {hechas}
            <small>de {total}</small>
          </dd>
        </div>
        <div>
          <dt>Duración</dt>
          <dd>
            {resumen?.duracion_min ? resumen.duracion_min : "—"}
            <small>min</small>
          </dd>
        </div>
      </dl>
      {sinEnviar ? (
        <p className="resumen__aviso">
          Hay series guardadas solo en el teléfono. Los kilos, la duración y los Récords aparecen
          cuando se envíen.
        </p>
      ) : null}

      {resumen?.records.length ? (
        <ul className="resumen__records">
          {resumen.records.map((r) => (
            <li key={r.exercise_id}>
              <span>
                <b>Récord</b> en {r.nombre}. El anterior era {num(r.anterior, 1)} kg.
              </span>
              <b>{num(r.e1rm, 1)} kg</b>
            </li>
          ))}
        </ul>
      ) : null}

      <NotasAtleta
        dia={dia}
        etiqueta="Contale al coach cómo fue"
        placeholder="Molestias, sensaciones, algo que cambiaste"
      />
      <Enlace to={rutas.hoy} dir="atras" className="boton boton--ancho">
        Volver a Hoy
      </Enlace>
      <Enlace to={rutas.dia(id)} end dir="atras" className="chato">
        Revisar el día
      </Enlace>
    </div>
  );
}
