import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import useSWR from "swr";
import { colorDeBasico } from "../basicos";
import { fechaCorta } from "../fecha";
import { rutas } from "../marco/rutas";
import { Enlace, useIr } from "../marco/transicion";
import { num } from "../numero";
import { Aro } from "../piezas/Aro";
import { Icono } from "../piezas/Icono";
import { Notas } from "../piezas/Notas";
import { SinDatos } from "../piezas/SinDatos";
import { Tipo } from "../piezas/Tipo";
import { ultimaCreada, useDiaQueToca, useSemana, useSemanas } from "../registro/lecturas";
import { useRegistro } from "../registro/registro";
import { swrKeys } from "../swr";
import type {
  MesocicloConSemanas,
  ProgramDayCard,
  ProgramWeekConAvance,
  ProgramWeekDetail,
  VolumenMusculo,
} from "../types";

export function Programa() {
  const { weekId } = useParams();
  const { search } = useLocation();
  const { data: semanas, error, mutate } = useSemanas();
  const { data: mesociclos } = useSWR<MesocicloConSemanas[]>(swrKeys.mesociclos());
  const ultima = ultimaCreada(semanas ?? []);
  const id = Number(weekId); // NaN sin semana en la dirección
  const { data: semana, error: errorSemana, mutate: releer } = useSemana(id);

  if (!semanas) return <SinDatos error={error} reintentar={() => void mutate()} />;
  if (!Number.isInteger(id)) {
    // Conserva la hoja que venga en la dirección: /trac?returnTo=/programs llega así.
    return ultima ? <Navigate to={rutas.semana(ultima.id) + search} replace /> : <SinSemanas />;
  }
  if (!semana && errorSemana) {
    return <SinDatos error={errorSemana} reintentar={() => void releer()} />;
  }

  // El mesociclo sale de la semana que se mira: un enlace directo no depende de lo elegido antes.
  const elegida = semanas.find((s) => s.id === id) ?? semana;
  const mesociclo_id = elegida?.mesociclo_id ?? null;
  const delMesociclo = semanas
    .filter((s) => s.mesociclo_id === mesociclo_id)
    .sort((a, b) => a.semana - b.semana || a.id - b.id);
  return (
    <div className="pagina">
      <header className="cabecera">
        <h1>Programa</h1>
        <ElegirMesociclo semanas={semanas} mesociclos={mesociclos ?? []} actual={mesociclo_id} />
      </header>
      <Semanas
        semanas={delMesociclo}
        elegida={id}
        siguiente={ultima && ultima.mesociclo_id === mesociclo_id ? ultima.semana + 1 : null}
      />
      {semana ? <Semana key={semana.id} semana={semana} /> : null}
    </div>
  );
}

function SinSemanas() {
  return (
    <div className="pagina">
      <header className="cabecera">
        <h1>Programa</h1>
      </header>
      <section className="bloque">
        <h2 className="bloque__titulo">Todavía no hay semanas</h2>
        <p className="tenue">
          El programa lo arma el coach. Abrí Claude Code en la carpeta del proyecto y pedile que arme
          la primera semana.
        </p>
      </section>
    </div>
  );
}

function ElegirMesociclo({
  semanas,
  mesociclos,
  actual,
}: {
  semanas: ProgramWeekConAvance[];
  mesociclos: MesocicloConSemanas[];
  actual: number | null;
}) {
  const ir = useIr();
  const de = (id: number | null) => semanas.filter((s) => s.mesociclo_id === id);
  // Uno sin semanas no tiene nada para mostrar.
  const opciones: Array<{ id: number | null; nombre: string }> = mesociclos.filter(
    (m) => de(m.id).length > 0
  );
  if (de(null).length > 0) opciones.push({ id: null, nombre: "Sin mesociclo" });
  if (opciones.length < 2) {
    return <p>{opciones[0]?.id == null ? "" : opciones[0].nombre}</p>;
  }
  return (
    <label className="elegir">
      <span className="solo-lector">Mesociclo</span>
      <select
        value={actual ?? ""}
        onChange={(e) => {
          const destino = ultimaCreada(de(e.target.value === "" ? null : Number(e.target.value)));
          if (destino) ir(rutas.semana(destino.id), "plano");
        }}
      >
        {opciones.map((m) => (
          <option key={m.id ?? ""} value={m.id ?? ""}>
            {m.nombre}
          </option>
        ))}
      </select>
      <Icono n="abajo" t={16} />
    </label>
  );
}

const avance = (s: { n_series: number; n_series_hechas: number }) =>
  s.n_series ? s.n_series_hechas / s.n_series : 0;

// Una columna por semana: el alto es lo programado y el relleno, lo hecho.
function Semanas({
  semanas,
  elegida,
  siguiente,
}: {
  semanas: ProgramWeekConAvance[];
  elegida: number;
  siguiente: number | null;
}) {
  const lista = useRef<HTMLElement>(null);
  // Si no entran todas, que la elegida quede a la vista.
  useEffect(() => {
    const actual = lista.current?.querySelector<HTMLElement>("[aria-current]");
    if (lista.current && actual) {
      lista.current.scrollLeft = actual.offsetLeft - lista.current.clientWidth / 2;
    }
  }, [elegida, semanas.length]);
  const maximo = Math.max(1, ...semanas.map((s) => s.n_series));
  const aca = semanas.findIndex((s) => s.id === elegida);
  return (
    <nav className="semanas" aria-label="Semanas" ref={lista}>
      {semanas.map((s, i) => (
        <Enlace
          key={s.id}
          to={rutas.semana(s.id)}
          dir={i > aca ? "adelante" : "atras"}
          aria-label={`Semana ${s.semana}, ${s.n_series_hechas} de ${s.n_series} series`}
        >
          <span
            className="semanas__columna"
            style={{ "--alto": s.n_series / maximo, "--hecho": avance(s) } as React.CSSProperties}
          >
            <i />
          </span>
          <b>{s.semana}</b>
        </Enlace>
      ))}
      {siguiente != null ? (
        <p>
          El coach arma la {siguiente} cuando termines la {siguiente - 1}.
        </p>
      ) : null}
    </nav>
  );
}

function Semana({ semana }: { semana: ProgramWeekDetail }) {
  const total = semana.days.reduce((n, d) => n + d.n_series, 0);
  const hechas = semana.days.reduce((n, d) => n + d.n_series_hechas, 0);
  const { data: toca } = useDiaQueToca();
  const detalle = [semana.nombre, semana.bloque].filter(Boolean).join(", ");
  return (
    <div className="programa">
      <section>
        <h2>Semana {semana.semana}</h2>
        <p className="tenue">
          {detalle ? `${detalle}. ` : ""}
          {hechas} de {total} series.
        </p>
        {semana.days.length > 0 ? (
          <ol className="filas dias">
            {semana.days.map((d) => (
              <FilaDia key={d.id} dia={d} toca={d.id === toca?.day_id} />
            ))}
          </ol>
        ) : (
          <p className="tenue">El coach todavía no cargó los días de esta semana.</p>
        )}
      </section>
      <div className="programa__lado">
        {semana.notas ? (
          <section className="bloque">
            <h2 className="bloque__titulo">Notas del coach</h2>
            <Notas texto={semana.notas} />
          </section>
        ) : null}
        <Musculos week_id={semana.id} />
      </div>
    </div>
  );
}

function FilaDia({ dia, toca }: { dia: ProgramDayCard; toca: boolean }) {
  const pct = avance(dia);
  return (
    <li>
      <Enlace to={rutas.dia(dia.id)} className={toca ? "fila-dia fila-dia--toca" : "fila-dia"}>
        <Aro
          avance={pct}
          color={pct === 1 ? "var(--accion)" : colorDeBasico(...(dia.nombre_ejercicios?.split(" · ") ?? []))}
        >
          <b>{dia.dia}</b>
        </Aro>
        <span className="fila-dia__texto">
          <b style={{ viewTransitionName: `dia-${dia.id}` }}>{dia.titulo ?? `Día ${dia.dia}`}</b>
          {dia.nombre_ejercicios ? <span className="tenue">{dia.nombre_ejercicios}</span> : null}
          <span className="fila-dia__datos">
            <Tipo tipo={dia.tipo} />
            <span>{dia.fecha ? fechaCorta(dia.fecha) : toca ? "Te toca hoy" : "Sin fecha"}</span>
            <span>
              {dia.n_series_hechas > 0
                ? `${dia.n_series_hechas} de ${dia.n_series} series`
                : `${dia.n_series} series`}
            </span>
          </span>
        </span>
        <Icono n="adelante" t={18} />
      </Enlace>
    </li>
  );
}

// La vista separa cada cabeza de cada músculo: son como cuarenta filas.
const MUSCULOS_A_LA_VISTA = 8;

function Musculos({ week_id }: { week_id: number }) {
  // keepPreviousData: false (pisa el global): no mostrar los números de otra semana.
  const { data } = useSWR<VolumenMusculo[]>(swrKeys.programVolumen(week_id), {
    keepPreviousData: false,
  });
  const sinEnviar = useRegistro().pendientes.some((p) => p.week_id === week_id);
  const [todos, setTodos] = useState(false);
  if (!data?.length) return null;
  const maximo = Math.max(...data.map((m) => m.series_programadas));
  return (
    <section className="bloque bloque--musculos">
      <h2 className="bloque__titulo">Series por músculo</h2>
      <ul className="musculos">
        {(todos ? data : data.slice(0, MUSCULOS_A_LA_VISTA)).map((m) => (
          <li key={m.musculo_id}>
            <span>{m.musculo}</span>
            <span
              className="musculos__barra"
              style={
                {
                  "--programado": m.series_programadas / maximo,
                  "--hecho": m.series_completadas / m.series_programadas,
                } as React.CSSProperties
              }
            >
              <i />
            </span>
            <span>
              <b>{num(m.series_completadas)}</b> de {num(m.series_programadas)}
            </span>
          </li>
        ))}
      </ul>
      {data.length > MUSCULOS_A_LA_VISTA ? (
        <button type="button" className="chato" aria-expanded={todos} onClick={() => setTodos(!todos)}>
          {todos ? "Ver menos" : `Ver los ${data.length} músculos`}
        </button>
      ) : null}
      <p className="tenue">
        Completadas de programadas. Las series donde el músculo ayuda cuentan una parte.
        {sinEnviar ? " Falta sumar las que están solo en el teléfono." : ""}
      </p>
    </section>
  );
}
