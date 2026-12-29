import { useSearchParams } from "react-router-dom";
import useSWR from "swr";
import { fechaCorta, fechaLarga, fechaPasada, hoyLocal, sumarDias } from "../../fecha";
import { useHoja } from "../../hojas/useHoja";
import { kcalDeMacros, MACROS } from "../../macros";
import { num } from "../../numero";
import { Notas } from "../../piezas/Notas";
import { swrKeys } from "../../swr";
import type { IngestaDiaria, NutricionDia, NutricionRangoDia, ObjetivoNutricional } from "../../types";
import { Tira } from "./Tira";

const DIAS_DE_LA_TIRA = 21;

export function Nutricion() {
  const hoy = hoyLocal();
  const { abrir } = useHoja();
  // La fecha vive en la dirección: recargar o volver de otra pantalla no la pierde.
  const [params, setParams] = useSearchParams();
  const fecha = fechaPasada(params.get("fecha"));
  const irA = (nueva: string) =>
    setParams(nueva === hoy ? {} : { fecha: nueva }, { replace: true, preventScrollReset: true });

  const fechas = Array.from({ length: DIAS_DE_LA_TIRA }, (_, i) =>
    sumarDias(hoy, i + 1 - DIAS_DE_LA_TIRA)
  );
  const { data: rango } = useSWR<NutricionRangoDia[]>(swrKeys.nutricionRango(fechas[0], hoy));
  const porFecha = new Map(rango?.map((d) => [d.fecha, d]));

  // keepPreviousData: false (pisa el global): nunca mostrar lo de otra fecha.
  const { data, error, mutate } = useSWR<NutricionDia>(swrKeys.nutricionDia(fecha), {
    keepPreviousData: false,
  });
  // Mientras llega el día alcanza con la tira, que ya trae su ingesta y su objetivo.
  const dia = data ?? porFecha.get(fecha);

  return (
    <div className="pagina">
      <header className="cabecera">
        <div>
          <h1>Nutrición</h1>
          <p>{fecha === hoy ? "Hoy" : fechaLarga(fecha)}</p>
        </div>
        <label className="campo nutricion__fecha">
          <span className="solo-lector">Ir a otra fecha</span>
          <input
            type="date"
            value={fecha}
            max={hoy}
            onChange={(e) => e.target.value && irA(fechaPasada(e.target.value))}
          />
        </label>
      </header>
      <Tira fechas={fechas} porFecha={porFecha} elegida={fecha} onElegir={irA} />
      {dia ? (
        <div className="nutricion">
          <section aria-label="Ingesta diaria">
            {/* key: al cambiar de fecha los discos y las barras entran de nuevo. */}
            <Ingesta key={fecha} ingesta={dia.ingesta} objetivo={dia.objetivo} />
            <button
              type="button"
              className={`boton boton--ancho${dia.ingesta ? " boton--secundario" : ""}`}
              onClick={() => abrir("ingesta", fecha)}
            >
              {dia.ingesta ? "Corregir ingesta" : "Cargar ingesta"}
            </button>
          </section>
          <aside>
            <Objetivo objetivo={dia.objetivo} />
            <dl className="datos">
              <Pasos data={data} fallo={error != null} esHoy={fecha === hoy} />
              <Promedio dias={fechas.slice(-8, -1).map((f) => porFecha.get(f))} />
            </dl>
          </aside>
        </div>
      ) : error ? (
        <div className="nutricion__falla" role="alert">
          <p>No se pudo cargar este día. Hace falta conexión para verlo por primera vez.</p>
          <button type="button" className="boton" onClick={() => void mutate()}>
            Reintentar
          </button>
        </div>
      ) : (
        <p className="tenue" role="status">
          Cargando…
        </p>
      )}
    </div>
  );
}

function Ingesta({
  ingesta,
  objetivo,
}: {
  ingesta: IngestaDiaria | null;
  objetivo: ObjetivoNutricional | null;
}) {
  const faltan = ingesta && objetivo ? objetivo.kcal - ingesta.kcal : null;
  return (
    <>
      {ingesta ? (
        <p className="nutricion__kcal">
          {num(ingesta.kcal)} <small>kcal</small>
        </p>
      ) : (
        <p className="nutricion__kcal nutricion__kcal--falta">No cargado</p>
      )}
      <p className="nutricion__lectura">
        {!ingesta
          ? objetivo
            ? `El objetivo es ${num(objetivo.kcal)} kcal.`
            : "Tampoco hay un objetivo del coach para esta fecha."
          : faltan == null
            ? "Sin objetivo del coach para comparar."
            : faltan > 0
              ? `Te quedan ${num(faltan)} para el objetivo.`
              : faltan === 0
                ? "Justo en el objetivo."
                : `Te pasaste del objetivo por ${num(-faltan)}.`}
      </p>
      <Barra ingesta={ingesta} meta={objetivo?.kcal ?? null} />
      <ul className="macros">
        {MACROS.map(({ clave, nombre, color }) => {
          const gramos = ingesta?.[clave] ?? null;
          const meta = objetivo?.[clave] ?? null;
          const demas = gramos != null && meta != null ? gramos - meta : 0;
          return (
            <li key={clave} style={{ "--color": color } as React.CSSProperties}>
              <span className="macros__nombre">{nombre}</span>
              <span className="macros__valor">
                <b>{num(gramos)}</b> {meta != null ? `de ${num(meta)} g` : "g"}
                {demas > 0 ? <em>{num(demas)} g de más</em> : null}
              </span>
              {meta != null ? (
                <span className="macros__barra" aria-hidden="true">
                  <i
                    style={
                      { "--parte": meta > 0 ? Math.min(1, (gramos ?? 0) / meta) : 0 } as React.CSSProperties
                    }
                  />
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {ingesta?.comentario ? (
        <p className="nutricion__comentario">
          <span className="tenue">Tu comentario:</span> {ingesta.comentario}
        </p>
      ) : null}
    </>
  );
}

/** Las kcal como discos de una barra: cada macro ocupa lo que aporta. Lo que dice está escrito al lado. */
function Barra({ ingesta, meta }: { ingesta: IngestaDiaria | null; meta: number | null }) {
  const kcal = ingesta?.kcal ?? 0;
  const largo = Math.max(kcal, meta ?? 0, 1) * 1.06;
  const deMacros = ingesta ? kcalDeMacros(ingesta) : 0;
  return (
    <div className="kcal-barra" aria-hidden="true">
      <span className="kcal-barra__eje" />
      <div className="kcal-barra__discos">
        {ingesta && deMacros > 0
          ? MACROS.map(({ clave, kcalPorGramo, color }, i) => (
              <i
                key={clave}
                style={
                  {
                    "--parte": ((ingesta[clave] * kcalPorGramo) / deMacros) * (kcal / largo),
                    "--color": color,
                    "--i": i,
                  } as React.CSSProperties
                }
              />
            ))
          : null}
      </div>
      {meta ? (
        <span className="kcal-barra__meta" style={{ left: `${(meta / largo) * 100}%` }}>
          <em>{num(meta)}</em>
        </span>
      ) : null}
    </div>
  );
}

function Objetivo({ objetivo }: { objetivo: ObjetivoNutricional | null }) {
  return (
    <section className="bloque">
      <h2 className="bloque__titulo">Objetivo del coach</h2>
      {objetivo ? (
        <>
          {objetivo.nota ? <Notas texto={objetivo.nota} /> : null}
          <p className="tenue nutricion__rige">Rige desde el {fechaCorta(objetivo.pautado_en)}.</p>
        </>
      ) : (
        <p className="tenue">
          No había un objetivo pautado para esta fecha. Lo define el coach al armar la semana.
        </p>
      )}
    </section>
  );
}

function Pasos({
  data,
  fallo,
  esHoy,
}: {
  data: NutricionDia | undefined;
  fallo: boolean;
  esHoy: boolean;
}) {
  return (
    <div>
      <dt>Pasos diarios</dt>
      <dd>{num(data?.pasos?.pasos)}</dd>
      {data?.pasos ? null : (
        <p>
          {!data
            ? fallo
              ? "No se pudieron leer."
              : "Cargando…"
            : esHoy
              ? "Llegan solos desde el iPhone después de medianoche."
              : "No llegaron para esta fecha."}
        </p>
      )}
    </div>
  );
}

/** Solo promedia los días cargados. Hoy no entra: suele estar a medias. */
function Promedio({ dias }: { dias: Array<NutricionRangoDia | undefined> }) {
  const cargados = dias.flatMap((d) => (d?.ingesta ? [d.ingesta.kcal] : []));
  const promedio = cargados.length
    ? Math.round(cargados.reduce((suma, kcal) => suma + kcal, 0) / cargados.length)
    : null;
  return (
    <div>
      <dt>Promedio de los últimos 7 días</dt>
      <dd>
        {num(promedio)}
        <small>kcal</small>
      </dd>
      {dias.some(Boolean) ? (
        <p>
          {cargados.length} de {dias.length} cargados, sin contar hoy
        </p>
      ) : null}
    </div>
  );
}
