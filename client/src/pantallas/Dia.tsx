import { useParams } from "react-router-dom";
import useSWR from "swr";
import { colorDeBasico } from "../basicos";
import { hoyLocal } from "../fecha";
import { useHoja } from "../hojas/useHoja";
import { rutas } from "../marco/rutas";
import { Enlace } from "../marco/transicion";
import { Icono } from "../piezas/Icono";
import { Luces } from "../piezas/Luces";
import { Notas } from "../piezas/Notas";
import { NotasAtleta } from "../piezas/NotasAtleta";
import { SinDatos } from "../piezas/SinDatos";
import { Tipo } from "../piezas/Tipo";
import { useGuardarAlSalir } from "../piezas/useGuardarAlSalir";
import { EstadoGuardado } from "../registro/EstadoGuardado";
import { guardarDia, useDia } from "../registro/lecturas";
import { swrKeys } from "../swr";
import type { ProgramDayDetail, ProgramExerciseCard, Seccion, TracEntry } from "../types";

const SECCIONES: Array<[Seccion, string]> = [
  ["main", "Básicos"],
  ["accesorio", "Accesorios"],
  ["core", "Core y opcionales"],
];
const completo = (e: ProgramExerciseCard) => e.n_series_hechas >= e.n_series;

export function Dia() {
  const { data: dia, error, mutate } = useDia(Number(useParams().dayId));
  if (!dia) return <SinDatos error={error} reintentar={() => void mutate()} />;
  // `key`: lo escrito en un día no puede guardarse en otro.
  return <EnDetalle key={dia.id} dia={dia} />;
}

function EnDetalle({ dia }: { dia: ProgramDayDetail }) {
  const total = dia.exercises.reduce((n, e) => n + e.n_series, 0);
  const hechas = dia.exercises.reduce((n, e) => n + e.n_series_hechas, 0);
  const basicos = dia.exercises.filter((e) => e.seccion === "main").map((e) => e.nombre);
  return (
    <div className="pagina">
      <header className="cabecera-sub">
        <Enlace
          to={rutas.semana(dia.week_id)}
          end
          dir="atras"
          className="redondo"
          aria-label="Volver a la semana"
        >
          <Icono n="atras" />
        </Enlace>
        <p>
          Semana {dia.semana}, día {dia.dia}
        </p>
        <EstadoGuardado />
      </header>
      <div
        className="dia__titulo"
        style={{ "--color": colorDeBasico(...basicos) } as React.CSSProperties}
      >
        <h1 style={{ viewTransitionName: `dia-${dia.id}` }}>{dia.titulo ?? `Día ${dia.dia}`}</h1>
        <p>
          <Tipo tipo={dia.tipo} /> {hechas} de {total} series
        </p>
      </div>

      <div className="dia">
        <BotonPrincipal dia={dia} empezado={hechas > 0} />
        <div className="dia__lista">
          {dia.exercises.length === 0 ? (
            <p className="tenue">El coach todavía no cargó ejercicios para este día.</p>
          ) : null}
          {SECCIONES.map(([seccion, nombre]) => {
            const ejercicios = dia.exercises.filter((e) => e.seccion === seccion);
            if (ejercicios.length === 0) return null;
            return (
              <section key={seccion}>
                <h2>{nombre}</h2>
                <ul className="filas">
                  {ejercicios.map((e) => (
                    <li key={e.id}>
                      <Enlace
                        to={rutas.ejercicio(dia.id, e.id)}
                        className={completo(e) && e.n_series > 0 ? "fila-ej fila-ej--hecha" : "fila-ej"}
                      >
                        <span>
                          <b style={{ viewTransitionName: `ej-${e.id}` }}>{e.nombre}</b>
                          <span className="tenue">{objetivo(e)}</span>
                        </span>
                        <Luces total={e.n_series} hechas={e.n_series_hechas} />
                      </Enlace>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        <div className="dia__lado">
          {dia.notas ? (
            <section className="bloque">
              <h2 className="bloque__titulo">Notas del coach</h2>
              <Notas texto={dia.notas} />
            </section>
          ) : null}
          {dia.warmup ? (
            <details className="bloque plegable" open={hechas === 0}>
              <summary>
                <h2 className="bloque__titulo">Entrada en calor</h2>
                <Icono n="abajo" t={18} />
              </summary>
              <Notas texto={dia.warmup} />
            </details>
          ) : null}
          <Sesion dia={dia} />
          <section className="bloque">
            <NotasAtleta
              dia={dia}
              etiqueta="Tus notas para el coach"
              placeholder="Cómo te sentiste, qué dolió, qué salteaste"
            />
          </section>
        </div>
      </div>
    </div>
  );
}

const objetivo = (e: ProgramExerciseCard): string =>
  [e.reps_text, e.carga_text, e.rpe_text && `RPE ${e.rpe_text}`].filter(Boolean).join(", ") ||
  "Sin objetivo";

function BotonPrincipal({ dia, empezado }: { dia: ProgramDayDetail; empezado: boolean }) {
  // La pantalla del ejercicio ya abre en su próxima serie sin hacer.
  const proximo = dia.exercises.find((e) => !completo(e));
  if (proximo) {
    return (
      <Enlace to={rutas.ejercicio(dia.id, proximo.id)} className="boton dia__boton">
        {empezado ? `Seguir con ${proximo.nombre}` : "Empezar el día"}
      </Enlace>
    );
  }
  return empezado ? (
    <Enlace to={rutas.resumen(dia.id)} className="boton dia__boton">
      Ver el resumen
    </Enlace>
  ) : null;
}

// La fecha y las horas las pone el server con la primera y la última serie. Acá se corrigen.
function Sesion({ dia }: { dia: ProgramDayDetail }) {
  const { abrir } = useHoja();
  const fechaTrac = dia.fecha ?? hoyLocal();
  const { data: trac } = useSWR<TracEntry | null>(swrKeys.trac(fechaTrac), {
    keepPreviousData: false,
  });
  return (
    <section className="bloque sesion">
      <h2 className="bloque__titulo">Sesión</h2>
      <div className="sesion__campos">
        <Momento dia={dia} campo="fecha" etiqueta="Fecha" />
        <Momento dia={dia} campo="hora_inicio" etiqueta="Inicio" />
        <Momento dia={dia} campo="hora_fin" etiqueta="Fin" />
      </div>
      <p className="tenue">Se completan solas con la primera y la última serie.</p>
      <button
        type="button"
        className="boton boton--secundario boton--ancho"
        onClick={() => abrir("trac", fechaTrac)}
      >
        {trac ? "Corregir" : "Cargar"} el Trac {dia.fecha ? "de este día" : "de hoy"}
      </button>
    </section>
  );
}

function Momento({
  dia,
  campo,
  etiqueta,
}: {
  dia: ProgramDayDetail;
  campo: "fecha" | "hora_inicio" | "hora_fin";
  etiqueta: string;
}) {
  // Las horas que pone el server traen segundos, y el campo es de horas y minutos.
  const guardado = campo === "fecha" ? dia.fecha : (dia[campo]?.slice(0, 5) ?? null);
  const entrada = useGuardarAlSalir(
    guardado,
    (valor) => guardarDia(dia.id, { [campo]: valor }),
    "No se guardó el cambio. Probá de nuevo con conexión."
  );
  return (
    <label className="campo">
      <span>{etiqueta}</span>
      <input type={campo === "fecha" ? "date" : "time"} {...entrada} />
    </label>
  );
}
