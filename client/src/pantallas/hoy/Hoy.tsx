import useSWR from "swr";
import { colorDeBasico } from "../../basicos";
import { fechaCorta, fechaLarga, hace, hoyLocal, sumarDias } from "../../fecha";
import { useHoja } from "../../hojas/useHoja";
import { rutas } from "../../marco/rutas";
import { Enlace } from "../../marco/transicion";
import { num } from "../../numero";
import { Aro } from "../../piezas/Aro";
import { Icono, type NombreIcono } from "../../piezas/Icono";
import { swrKeys } from "../../swr";
import { useDiaQueToca, type Toca } from "../../registro/lecturas";
import { ITEMS_TRAC } from "../../trac";
import type { NutricionDia, Stats, TracEntry } from "../../types";
import { Basicos } from "./Basicos";
import { Entrenamiento } from "./Entrenamiento";
import { Volumen } from "./Volumen";

export function Hoy() {
  const hoy = hoyLocal();
  const { abrir } = useHoja();
  const { data: toca, error, mutate } = useDiaQueToca();
  const { data: stats } = useSWR<Stats>(swrKeys.stats());
  return (
    <div className="pagina hoy">
      <header className="cabecera">
        <div>
          <h1>Hoy</h1>
          <p>{fechaLarga(hoy)}</p>
        </div>
        <button
          type="button"
          className="redondo solo-telefono"
          aria-label="Ajustes"
          onClick={() => abrir("ajustes")}
        >
          <Icono n="ajustes" />
        </button>
      </header>
      <Entrenamiento toca={toca} error={error} reintentar={() => void mutate()} />
      <TracDeHoy hoy={hoy} />
      {toca?.semana && toca.semana.days.length > 0 ? <Semana toca={toca} semana={toca.semana} hoy={hoy} /> : null}
      {stats ? <Basicos basicos={stats.basicos} /> : null}
      <Diario hoy={hoy} stats={stats} />
      {stats ? <Volumen semanas={stats.volumen_semanal} /> : null}
    </div>
  );
}

function TracDeHoy({ hoy }: { hoy: string }) {
  const { abrir } = useHoja();
  // keepPreviousData: false (pisa el global): pasada la medianoche, no mostrar el de ayer.
  const { data: trac } = useSWR<TracEntry | null>(swrKeys.trac(hoy), { keepPreviousData: false });
  return (
    <section className="bloque trac-hoy">
      <h2>{trac ? "Cómo llegaste hoy" : "¿Cómo llegaste hoy?"}</h2>
      <ul className="trac-hoy__items">
        {ITEMS_TRAC.map(({ clave, corto, nombre }) => {
          const valor = trac?.[clave] ?? null;
          return (
            <li key={clave} className={valor != null && valor <= 2 ? "baja" : undefined}>
              <i style={{ "--valor": valor ?? 0 } as React.CSSProperties} />
              <span aria-hidden="true">{corto}</span>
              <span className="solo-lector">
                {nombre}: {valor == null ? "sin registrar" : `${valor} de 5`}
              </span>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className={`boton boton--ancho${trac ? " boton--secundario" : ""}`}
        onClick={() => abrir("trac", hoy)}
      >
        {trac ? "Corregir Trac" : "Cargar Trac"}
      </button>
    </section>
  );
}

function Semana({
  toca,
  semana,
  hoy,
}: {
  toca: Toca;
  semana: NonNullable<Toca["semana"]>;
  hoy: string;
}) {
  return (
    <section className="bloque semana-hoy">
      <div className="titulo-con-accion">
        <h2>Semana {semana.semana}</h2>
        <Enlace to={rutas.semana(semana.id)} className="chato">
          Ver programa
        </Enlace>
      </div>
      <ol className="semana-hoy__dias">
        {semana.days.map((d) => {
          const avance = d.n_series ? d.n_series_hechas / d.n_series : 0;
          const deHoy = d.id === toca.day_id;
          return (
            <li key={d.id}>
              <Enlace
                to={rutas.dia(d.id)}
                className={deHoy ? "toca" : undefined}
                aria-label={`Día ${d.dia}${d.titulo ? `, ${d.titulo}` : ""}, ${d.n_series_hechas} de ${d.n_series} series${deHoy ? ", te toca hoy" : ""}`}
              >
                <Aro
                  tam={54}
                  avance={avance}
                  color={
                    avance === 1
                      ? "var(--accion)"
                      : colorDeBasico(...(d.nombre_ejercicios?.split(" · ") ?? []))
                  }
                >
                  <b>{d.dia}</b>
                </Aro>
                <span>
                  {d.fecha === hoy || (deHoy && !d.fecha)
                    ? "hoy"
                    : d.fecha
                      ? fechaCorta(d.fecha).split(" ").slice(0, 2).join(" ")
                      : "—"}
                </span>
              </Enlace>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Diario({ hoy, stats }: { hoy: string; stats: Stats | undefined }) {
  const sinAnterior = { keepPreviousData: false };
  const { data: deHoy } = useSWR<NutricionDia>(swrKeys.nutricionDia(hoy), sinAnterior);
  const { data: deAyer } = useSWR<NutricionDia>(swrKeys.nutricionDia(sumarDias(hoy, -1)), sinAnterior);
  const peso = stats?.tendencia_peso.slice(-1)[0];
  const objetivo = deHoy?.objetivo?.kcal;
  return (
    <section className="diario" aria-label="Registro diario">
      <Dato
        a={rutas.nutricion}
        icono="nutricion"
        nombre="Ingesta de hoy"
        valor={deHoy?.ingesta ? num(deHoy.ingesta.kcal, 0) : "—"}
        unidad={objetivo ? `de ${num(objetivo, 0)} kcal` : "kcal"}
      />
      <Dato
        a={rutas.cuerpo}
        icono="cuerpo"
        nombre={peso ? `Peso, ${hace(peso.fecha)}` : "Peso"}
        valor={num(peso?.peso_kg)}
        unidad="kg"
      />
      <Dato a={rutas.nutricion} icono="pasos" nombre="Pasos de ayer" valor={num(deAyer?.pasos?.pasos)} />
    </section>
  );
}

function Dato({
  a,
  icono,
  nombre,
  valor,
  unidad,
}: {
  a: string;
  icono: NombreIcono;
  nombre: string;
  valor: string;
  unidad?: string;
}) {
  return (
    <Enlace to={a} dir="plano">
      <Icono n={icono} />
      <span>{nombre}</span>
      <b>
        {valor}
        {unidad ? <small>{unidad}</small> : null}
      </b>
    </Enlace>
  );
}
