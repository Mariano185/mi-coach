import { colorDeBasico } from "../../basicos";
import { rutas } from "../../marco/rutas";
import { Enlace } from "../../marco/transicion";
import { num } from "../../numero";
import { Focos } from "../../piezas/Focos";
import { useDia, useEjercicio, type Toca } from "../../registro/lecturas";
import type { ProgramDayDetail, ProgramExerciseCard } from "../../types";
import { Carga } from "../ejercicio/Carga";
import { textoObjetivo } from "../ejercicio/objetivo";
import { pesoInicial, proximaSinHacer } from "../ejercicio/useCarga";

/** Lo primero de Hoy: el Día que toca, con qué serie sigue y el botón para ir. */
export function Entrenamiento({
  toca,
  error,
  reintentar,
}: {
  toca: Toca | undefined;
  error: unknown;
  reintentar: () => void;
}) {
  const { data: dia, error: errorDia, mutate } = useDia(toca?.day_id ?? null);
  if (toca && toca.day_id === null) {
    return toca.semana_id === null ? (
      <Mensaje titulo="Todavía no hay programa">
        <p>Cuando el coach arme la primera semana, acá vas a ver qué te toca.</p>
      </Mensaje>
    ) : (
      <Mensaje titulo="No quedan días por empezar">
        <p>
          Falta que el coach arme la semana siguiente
          {toca.semana ? ` a la ${toca.semana.semana}` : ""}. Si dejaste algún día a medias, lo podés
          retomar desde Programa.
        </p>
      </Mensaje>
    );
  }
  if (dia) return <DelDia dia={dia} />;
  if (error || errorDia) {
    return (
      <Mensaje titulo="No se pudo cargar tu día">
        <p>Hace falta conexión para verlo por primera vez.</p>
        <button
          type="button"
          className="boton"
          onClick={() => {
            reintentar();
            void mutate();
          }}
        >
          Reintentar
        </button>
      </Mensaje>
    );
  }
  // Mismo alto que con datos, para que lo de abajo no salte cuando llegan.
  return <section className="tarima entreno entreno--espera" aria-busy="true" />;
}

function Mensaje({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="tarima entreno entreno--mensaje">
      <h2>{titulo}</h2>
      {children}
    </section>
  );
}

function DelDia({ dia }: { dia: ProgramDayDetail }) {
  const total = dia.exercises.reduce((n, e) => n + e.n_series, 0);
  const hechas = dia.exercises.reduce((n, e) => n + e.n_series_hechas, 0);
  const proximo = dia.exercises.find((e) => e.n_series_hechas < e.n_series);
  const basicos = dia.exercises.filter((e) => e.seccion === "main").map((e) => e.nombre);
  return (
    <section
      className="tarima entreno"
      style={{ "--color": colorDeBasico(...basicos) } as React.CSSProperties}
    >
      <div className="entreno__titulo">
        <p>
          Semana {dia.semana}, día {dia.dia}
        </p>
        <h2>{dia.titulo ?? `Día ${dia.dia}`}</h2>
      </div>
      {proximo ? <Proxima key={proximo.id} ejercicio={proximo} /> : <Focos />}
      <div className="entreno__pie">
        <span className="entreno__avance" style={{ "--hecho": total ? hechas / total : 0 } as React.CSSProperties} />
        <p>
          {hechas > 0 && proximo
            ? `${hechas} de ${total} series`
            : proximo
              ? `${dia.exercises.length} ${dia.exercises.length === 1 ? "ejercicio" : "ejercicios"}, ${total} series`
              : `${total} series hechas`}
        </p>
        <Enlace
          to={proximo ? rutas.ejercicio(dia.id, proximo.id) : rutas.resumen(dia.id)}
          className="boton"
        >
          {!proximo ? "Ver el resumen" : hechas > 0 ? "Seguir entrenando" : "Empezar"}
        </Enlace>
      </div>
    </section>
  );
}

/** La próxima serie sin hacer, con el mismo peso con el que va a abrir su pantalla. */
function Proxima({ ejercicio }: { ejercicio: ProgramExerciseCard }) {
  const { data: ej } = useEjercicio(ejercicio.id);
  const serie = ej && proximaSinHacer(ej.sets);
  const kg = ej && serie ? (serie.real_peso ?? pesoInicial(ej, serie)) : null;
  return (
    <>
      <div className="entreno__serie">
        {kg ? (
          <p className="entreno__kg">
            {num(kg)} <small>kg</small>
          </p>
        ) : null}
        <b>{ejercicio.nombre}</b>
        <p>
          {ej && serie
            ? `Serie ${serie.n_serie} de ${ej.sets.length}: ${textoObjetivo(serie, ej)}`
            : `${ejercicio.n_series} series`}
        </p>
      </div>
      {ej && kg ? (
        <div className="entreno__carga">
          <Carga ej={ej} kg={kg} objetivo={serie?.target_peso ?? null} />
        </div>
      ) : null}
    </>
  );
}
