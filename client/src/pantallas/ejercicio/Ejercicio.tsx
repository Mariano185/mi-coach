import { memo, useCallback, useRef } from "react";
import { useParams } from "react-router-dom";
import { rutas } from "../../marco/rutas";
import { Enlace, reducido, useIr } from "../../marco/transicion";
import { num } from "../../numero";
import { Dial } from "../../piezas/Dial";
import { avisar } from "../../piezas/avisar";
import { CONFIANZA_BAJA, E1rm, motivoSinE1rm } from "../../piezas/E1rm";
import { Icono } from "../../piezas/Icono";
import { Luces } from "../../piezas/Luces";
import { Notas } from "../../piezas/Notas";
import { Paso } from "../../piezas/Paso";
import { SinDatos } from "../../piezas/SinDatos";
import { EstadoGuardado } from "../../registro/EstadoGuardado";
import { useDia, useEjercicio } from "../../registro/lecturas";
import type { EjercicioVisto, SerieVista } from "../../registro/superponer";
import type { ProgramDayDetail, ProgramExerciseCard } from "../../types";
import { AvisoRecord } from "./AvisoRecord";
import { Carga, pasoDePeso } from "./Carga";
import {
  objetivoCorto,
  pideRpe,
  pieReps,
  pieRpe,
  repsIniciales,
  rpeInicial,
  textoObjetivo,
} from "./objetivo";
import { UltimaVez } from "./UltimaVez";
import { estaHecha, useCarga } from "./useCarga";

export function Ejercicio() {
  const { exerciseId } = useParams();
  const { data, error, mutate } = useEjercicio(Number(exerciseId));
  const { data: dia } = useDia(data?.day_id ?? null);
  if (!data) return <SinDatos error={error} reintentar={() => void mutate()} />;
  // `key`: cada ejercicio arranca de cero, y dejar uno guarda lo que faltaba.
  return <EnDetalle key={data.id} ej={data} dia={dia} />;
}

const completo = (e: ProgramExerciseCard) => e.n_series_hechas >= e.n_series;

/** El que sigue en el orden del día; si los de adelante están hechos, el primero que falte. */
function siguiente(dia: ProgramDayDetail | undefined, id: number): ProgramExerciseCard | undefined {
  const ejs = dia?.exercises ?? [];
  const aca = ejs.findIndex((e) => e.id === id);
  return (
    ejs.find((e, i) => i > aca && !completo(e)) ?? ejs.find((e) => e.id !== id && !completo(e))
  );
}

function EnDetalle({ ej, dia }: { ej: EjercicioVisto; dia: ProgramDayDetail | undefined }) {
  const orden = dia?.exercises.findIndex((e) => e.id === ej.id) ?? -1;
  const cabecera = (
    <header className="cabecera-sub">
      <Enlace to={rutas.dia(ej.day_id)} end dir="atras" className="redondo" aria-label="Volver al día">
        <Icono n="atras" />
      </Enlace>
      <p>
        Día {ej.dia}
        {dia && orden >= 0 ? `, ejercicio ${orden + 1} de ${dia.exercises.length}` : ""}
      </p>
      <EstadoGuardado />
    </header>
  );
  const alLado = (
    <>
      {ej.exercise_id != null && dia ? (
        <UltimaVez exercise_id={ej.exercise_id} day_id={dia.id} fecha={dia.fecha} />
      ) : null}
      {ej.notas ? (
        <section className="bloque">
          <h2 className="bloque__titulo">Notas del coach</h2>
          <Notas texto={ej.notas} />
        </section>
      ) : null}
      {dia ? <Vecinos dia={dia} actual={ej.id} /> : null}
    </>
  );

  if (ej.sets.length === 0) {
    return (
      <div className="serie">
        <section className="tarima serie__tarima">
          {cabecera}
          <div className="serie__titulo">
            <h1>{ej.nombre}</h1>
            <p>El coach todavía no cargó series para este ejercicio.</p>
          </div>
        </section>
        <div className="serie__lado">{alLado}</div>
      </div>
    );
  }
  return <Series ej={ej} dia={dia} cabecera={cabecera} alLado={alLado} />;
}

function Series({
  ej,
  dia,
  cabecera,
  alLado,
}: {
  ej: EjercicioVisto;
  dia: ProgramDayDetail | undefined;
  cabecera: React.ReactNode;
  alLado: React.ReactNode;
}) {
  const ir = useIr();
  const titulo = useRef<HTMLHeadingElement>(null);
  const reps = useRef<HTMLInputElement>(null);
  const rpe = useRef<HTMLInputElement>(null);

  const diaCompleto = !!dia && dia.exercises.every(completo);
  const carga = useCarga(ej, () => {
    if (diaCompleto) ir(rutas.resumen(ej.day_id));
  });
  const { serie, valores, vuelta, cambiar, invalidar, elegir, borrar, soltarCampo } = carga;

  const elegirEnTabla = useCallback(
    (s: SerieVista) => {
      elegir(s);
      // En el teléfono la tabla está más abajo que los campos.
      if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: reducido() ? "auto" : "smooth" });
    },
    [elegir]
  );

  const kg = valores.real_peso ?? 0;
  const paso = pasoDePeso(ej);
  // Hasta dónde llega la regla: con margen sobre lo pedido y sobre lo que se haya escrito.
  const maximo = Math.max(100, (serie.target_peso ?? 0) * 2, kg);

  const sigue = ej.sets.every(estaHecha) ? siguiente(dia, ej.id) : undefined;
  const conAlgo = serie.real_reps != null || serie.real_rpe != null || serie.real_peso != null;
  const campo = (cual: "real_peso" | "real_reps" | "real_rpe") => ({
    valor: valores[cual],
    vuelta,
    onCambio: (v: number | null, toque: boolean) => cambiar(cual, v, toque),
    onInvalido: () => invalidar(cual),
  });

  return (
    <div className="serie">
      <section
        className="tarima serie__tarima"
        aria-label="Cargar serie"
        onBlur={(e) => {
          if (e.target instanceof HTMLInputElement) soltarCampo();
        }}
      >
        {cabecera}
        <div className="serie__titulo">
          <h1 ref={titulo} tabIndex={-1} style={{ viewTransitionName: `ej-${ej.id}` }}>
            {ej.nombre}
          </h1>
          <p>
            Serie {serie.n_serie} de {ej.sets.length}. Objetivo: {textoObjetivo(serie, ej)}
          </p>
        </div>

        <Carga ej={ej} kg={kg} objetivo={serie.target_peso} />
        <Paso
          {...campo("real_peso")}
          grande
          etiqueta={ej.implemento === "peso_corporal" ? "Lastre, kg" : "Peso, kg"}
          paso={paso}
          min={0}
          max={999}
          inicial={serie.target_peso}
          rango="El peso va de 0 a 999 kg"
          onEnter={() => reps.current?.focus()}
        />
        <Dial valor={kg} paso={paso} max={maximo} onCambio={(v) => cambiar("real_peso", v, true)} />

        <div className="serie__elegir" role="group" aria-label="Elegir serie">
          {ej.sets.map((s) => (
            <button
              key={s.id}
              type="button"
              className="luz"
              aria-pressed={s.id === serie.id}
              aria-label={nombreSerie(s)}
              onClick={() => elegir(s)}
            >
              <i className={estaHecha(s) ? "prendida" : undefined}>{s.n_serie}</i>
            </button>
          ))}
        </div>

        <div className="serie__dos" data-vuelta={vuelta % 2}>
          <Paso
            {...campo("real_reps")}
            etiqueta="Reps"
            refInput={reps}
            paso={1}
            min={1}
            max={50}
            entero
            inicial={repsIniciales(serie, ej)}
            placeholder={num(repsIniciales(serie, ej))}
            rango="Las reps van de 1 a 50, sin decimales"
            pie={pieReps(serie, ej)}
            onEnter={() => rpe.current?.focus()}
          />
          <Paso
            {...campo("real_rpe")}
            etiqueta="RPE"
            refInput={rpe}
            paso={0.5}
            min={1}
            max={10}
            inicial={rpeInicial(serie, ej)}
            placeholder={num(rpeInicial(serie, ej))}
            rango="El RPE va de 1 a 10"
            pie={
              valores.real_rpe == null
                ? pieRpe(serie, ej)
                : valores.real_rpe >= 10
                  ? "al fallo"
                  : `te quedaban ${num(10 - valores.real_rpe)}`
            }
          />
        </div>

        <div className="serie__pie">
          <p role="status">
            <Estado serie={serie} pideRpe={pideRpe(serie, ej)} />
          </p>
          {conAlgo ? (
            <button
              type="button"
              className="chato"
              onClick={() => {
                borrar();
                avisar(`Serie ${serie.n_serie} borrada`);
                titulo.current?.focus(); // este botón desaparece: el foco no puede quedar en la nada
              }}
            >
              Borrar serie
            </button>
          ) : null}
        </div>

        {sigue ? (
          <Enlace to={rutas.ejercicio(ej.day_id, sigue.id)} className="sigue">
            <span>Sigue</span>
            <b>{sigue.nombre}</b>
            <Icono n="adelante" t={18} />
          </Enlace>
        ) : null}
        {carga.aviso ? (
          <AvisoRecord record={carga.aviso} ejercicio={ej.nombre} onCerrar={carga.cerrarAviso} />
        ) : null}
      </section>

      <div className="serie__lado">
        <Tabla ej={ej} elegida={serie.id} onElegir={elegirEnTabla} />
        <Totales ej={ej} />
        {alLado}
      </div>
    </div>
  );
}

const nombreSerie = (s: SerieVista) => `Serie ${s.n_serie}${estaHecha(s) ? ", hecha" : ""}`;

function Estado({ serie, pideRpe }: { serie: SerieVista; pideRpe: boolean }) {
  if (!estaHecha(serie)) {
    if (serie.real_reps != null) return "Falta el peso.";
    if (serie.real_rpe != null) return "Faltan las reps.";
    return pideRpe ? "Cargá las reps y el RPE que hiciste." : "Cargá las reps que hiciste.";
  }
  if (!serie.e1rm) {
    const motivo = motivoSinE1rm(serie);
    return motivo ? `Anotada. ${motivo.largo}.` : "Anotada.";
  }
  return (
    <>
      Anotada. e1RM <b>{num(serie.e1rm, 1)} kg</b>
      {serie.e1rm_confianza === "baja" ? `. ${CONFIANZA_BAJA}.` : null}
    </>
  );
}

// memo, igual que Totales: al ajustar un valor la pantalla se dibuja en cada paso del dedo, y estas
// dos solo cambian cuando la serie se guarda.
const Tabla = memo(function Tabla({
  ej,
  elegida,
  onElegir,
}: {
  ej: EjercicioVisto;
  elegida: number;
  onElegir: (s: SerieVista) => void;
}) {
  return (
    <section className="bloque">
      <h2 className="bloque__titulo">Series</h2>
      <table className="series">
        <thead>
          <tr>
            <th>
              <span className="solo-lector">Serie</span>
            </th>
            <th>Objetivo</th>
            <th>Real</th>
            <th>e1RM</th>
          </tr>
        </thead>
        <tbody>
          {ej.sets.map((s) => {
            const objetivo = objetivoCorto(s, ej);
            return (
              // El clic de toda la fila es comodidad: con teclado se llega al botón.
              <tr
                key={s.id}
                className={s.id === elegida ? "elegida" : undefined}
                onClick={() => onElegir(s)}
              >
                <td>
                  <button
                    type="button"
                    className="luz"
                    aria-pressed={s.id === elegida}
                    aria-label={nombreSerie(s)}
                  >
                    <i className={estaHecha(s) ? "prendida" : undefined}>{s.n_serie}</i>
                  </button>
                </td>
                <td>
                  {objetivo.principal} {objetivo.rpe ? <span>@{objetivo.rpe}</span> : null}
                </td>
                <td>
                  <Real s={s} />
                </td>
                <td>
                  <E1rm serie={s} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
});

function Real({ s }: { s: SerieVista }) {
  if (s.real_peso == null && s.real_reps == null && s.real_rpe == null) return <span>Sin hacer</span>;
  const rpe = s.real_rpe != null ? <span>@{num(s.real_rpe)}</span> : null;
  if (!estaHecha(s)) {
    return (
      <span>
        {s.real_peso != null ? num(s.real_peso) : "…"} × {s.real_reps ?? "…"} {rpe}
      </span>
    );
  }
  return (
    <>
      <b>
        {s.real_peso ? `${num(s.real_peso)} × ` : ""}
        {s.real_reps}
      </b>{" "}
      {rpe}
    </>
  );
}

const Totales = memo(function Totales({ ej }: { ej: EjercicioVisto }) {
  // Solo confianza alta: una serie de RPE bajo no es "la mejor" (ADR 0002).
  const mejor = Math.max(0, ...ej.sets.map((s) => (s.e1rm_confianza === "alta" ? (s.e1rm ?? 0) : 0)));
  // Peso por reps alcanza para sumar; el tonelaje del server no está mientras no hay señal.
  const tonelaje = ej.sets.reduce((t, s) => t + (s.real_peso ?? 0) * (s.real_reps ?? 0), 0);
  return (
    <dl className="datos">
      <div>
        <dt>Mejor e1RM del día</dt>
        <dd>
          {mejor ? (
            <>
              {num(mejor, 1)}
              <small>kg</small>
            </>
          ) : (
            "—"
          )}
        </dd>
      </div>
      <div>
        <dt>Tonelaje</dt>
        <dd>
          {num(tonelaje, 0)}
          <small>kg</small>
        </dd>
      </div>
    </dl>
  );
});

function Vecinos({ dia, actual }: { dia: ProgramDayDetail; actual: number }) {
  const aca = dia.exercises.findIndex((e) => e.id === actual);
  return (
    <nav className="vecinos" aria-label="Ejercicios del día">
      {dia.exercises.map((e, i) => (
        <Enlace
          key={e.id}
          to={rutas.ejercicio(dia.id, e.id)}
          dir={i > aca ? "adelante" : "atras"}
        >
          <span>{e.nombre}</span>
          <Luces total={e.n_series} hechas={e.n_series_hechas} />
        </Enlace>
      ))}
    </nav>
  );
}
