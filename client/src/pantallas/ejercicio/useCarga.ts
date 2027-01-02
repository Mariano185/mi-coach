// Cómo se carga un ejercicio, serie por serie: qué serie se está mirando, qué se cambió y
// todavía no se guardó, cuándo se guarda, cuándo se festeja un Récord y cuándo se pasa a la que
// sigue.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  alConfirmar,
  guardarSerie,
  useRegistro,
  type Cambios,
  type Valores,
} from "../../registro/registro";
import type { EjercicioVisto, SerieVista } from "../../registro/superponer";
import { pideRpe } from "./objetivo";
import { anotarRecordAvisado, recordYaAvisado } from "./recordsAvisados";

const GUARDAR_MS = 450; // desde el último cambio
const AVANZAR_MS = 1800; // desde el último cambio, sin ningún campo en foco
const ESPERAR_RESPUESTA_MS = 600; // si el server todavía no contestó si es Récord…
const ESPERAS_MAXIMAS = 4; // …y hasta cuándo
const QUIETO_MS = 450; // recién cambió la serie: un toque en este rato era para la anterior

export interface Record {
  set_id: number;
  e1rm: number;
  anterior: number;
}

export const estaHecha = (s: SerieVista): boolean => s.hecha === 1;

/** La próxima serie sin hacer: las que siguen a `desde` y, si no hay, alguna salteada antes. */
export function proximaSinHacer(sets: SerieVista[], desde = -1): SerieVista | undefined {
  return (
    sets.find((s, i) => i > desde && !estaHecha(s)) ?? sets.find((s) => !estaHecha(s))
  );
}

/** El peso con el que arranca una serie sin hacer: lo que se usó en la anterior si pedía lo
 *  mismo, o el objetivo. */
export function pesoInicial({ sets, implemento }: EjercicioVisto, s: SerieVista): number | null {
  const anterior = sets[sets.indexOf(s) - 1];
  if (anterior && estaHecha(anterior) && anterior.target_peso === s.target_peso) {
    return anterior.real_peso;
  }
  // Con el peso del cuerpo, si no se pide lastre es 0: sin esto habría que escribirlo cada vez.
  return s.target_peso ?? (implemento === "peso_corporal" ? 0 : null);
}

function aLaVista(ej: EjercicioVisto, s: SerieVista, sinGuardar: Cambios): Valores {
  const v = { real_peso: s.real_peso, real_reps: s.real_reps, real_rpe: s.real_rpe, ...sinGuardar };
  // Con reps ya cargadas no se inventa el peso: falta y se tiene que notar.
  if (v.real_peso == null && s.real_reps == null && sinGuardar.real_peso === undefined) {
    v.real_peso = pesoInicial(ej, s);
  }
  return v;
}

const escribiendo = () => document.activeElement instanceof HTMLInputElement;

export function useCarga(ej: EjercicioVisto, alTerminar: () => void) {
  const [elegida, setElegida] = useState(() => (proximaSinHacer(ej.sets) ?? ej.sets[0]).id);
  const [sinGuardar, setSinGuardar] = useState<Cambios>({});
  const [vuelta, setVuelta] = useState(0);
  const [aviso, setAviso] = useState<Record | null>(null);

  const serie = ej.sets.find((s) => s.id === elegida) ?? ej.sets[0];
  const valores = aLaVista(ej, serie, sinGuardar);

  const completa = (s: SerieVista) => estaHecha(s) && (s.real_rpe != null || !pideRpe(s, ej));

  // Si el server está por contestar por esta serie: puede ser Récord. Con algo que ya falló en la
  // cola no hay conexión, y no tiene sentido esperar.
  const { pendientes } = useRegistro();
  const enviando =
    pendientes.some((p) => p.set_id === serie.id) && pendientes.every((p) => p.intentos === 0);

  // Lo que necesitan los relojes y las salidas de la pantalla, siempre al día.
  const vivo = useRef({ ej, serie, valores, completa, alTerminar, enviando });
  vivo.current = { ej, serie, valores, completa, alTerminar, enviando };
  const cambios = useRef<Cambios>({});
  const invalidos = useRef(new Set<keyof Valores>());
  const relojGuardar = useRef<ReturnType<typeof setTimeout>>();
  const relojAvanzar = useRef<ReturnType<typeof setTimeout>>();
  const quietoHasta = useRef(0);
  const yaCompleta = useRef(completa(serie)); // corregir una serie completa no hace avanzar
  const record = useRef<Record | null>(null); // confirmado y sin avisar
  const esperas = useRef(0);

  const guardar = useCallback(() => {
    clearTimeout(relojGuardar.current);
    const nuevos = cambios.current;
    if (Object.keys(nuevos).length === 0) return;
    cambios.current = {};
    setSinGuardar({});
    const { ej, serie, valores } = vivo.current;
    const despues = { ...valores, ...nuevos };
    // Con reps, el peso que está a la vista también es un dato, aunque nadie lo haya tocado.
    const conPeso =
      despues.real_reps != null && !invalidos.current.has("real_peso")
        ? { real_peso: despues.real_peso }
        : {};
    guardarSerie(
      {
        set_id: serie.id,
        exercise_id: ej.id,
        day_id: ej.day_id,
        week_id: ej.week_id,
        ejercicio: ej.nombre,
        n_serie: serie.n_serie,
      },
      { real_peso: serie.real_peso, real_reps: serie.real_reps, real_rpe: serie.real_rpe },
      { ...nuevos, ...conPeso }
    );
  }, []);

  const mostrar = useCallback((s: SerieVista) => {
    clearTimeout(relojAvanzar.current);
    invalidos.current.clear();
    record.current = null;
    setAviso(null);
    yaCompleta.current = vivo.current.completa(s);
    setElegida(s.id);
    setVuelta((v) => v + 1); // campos nuevos: no arrastran lo escrito en la serie anterior
  }, []);

  const avanzar = useCallback(() => {
    if (escribiendo()) return; // al soltar el campo se vuelve a contar
    guardar();
    const { ej, serie, completa, alTerminar, enviando } = vivo.current;
    if (enviando && ej.rastrea_e1rm && esperas.current++ < ESPERAS_MAXIMAS) {
      relojAvanzar.current = setTimeout(avanzar, ESPERAR_RESPUESTA_MS);
      return;
    }
    const nuevo = record.current;
    record.current = null;
    if (nuevo && nuevo.set_id === serie.id && !recordYaAvisado(serie.id)) {
      anotarRecordAvisado(serie.id);
      setAviso(nuevo); // al cerrarse sigue de acá
      return;
    }
    if (yaCompleta.current || !completa(serie) || invalidos.current.size > 0) return;
    yaCompleta.current = true;
    const proxima = proximaSinHacer(ej.sets, ej.sets.indexOf(serie));
    if (!proxima) return alTerminar();
    quietoHasta.current = Date.now() + QUIETO_MS;
    mostrar(proxima);
  }, [guardar, mostrar]);

  const contarParaAvanzar = useCallback(() => {
    clearTimeout(relojAvanzar.current);
    esperas.current = 0;
    relojAvanzar.current = setTimeout(avanzar, AVANZAR_MS);
  }, [avanzar]);

  const cambiar = (campo: keyof Valores, v: number | null, toque: boolean) => {
    if (toque && Date.now() < quietoHasta.current) return;
    invalidos.current.delete(campo);
    cambios.current = { ...cambios.current, [campo]: v };
    setSinGuardar(cambios.current);
    clearTimeout(relojGuardar.current);
    relojGuardar.current = setTimeout(guardar, GUARDAR_MS);
    contarParaAvanzar();
  };

  const invalidar = (campo: keyof Valores) => {
    invalidos.current.add(campo);
    const { [campo]: _, ...resto } = cambios.current;
    cambios.current = resto;
    setSinGuardar(resto);
  };

  const elegir = useCallback(
    (s: SerieVista) => {
      if (s.id === vivo.current.serie.id) return;
      guardar();
      mostrar(s);
    },
    [guardar, mostrar]
  );

  const borrar = () => {
    clearTimeout(relojAvanzar.current);
    cambios.current = { real_peso: null, real_reps: null, real_rpe: null };
    invalidos.current.clear();
    guardar();
    yaCompleta.current = false;
    setVuelta((v) => v + 1);
  };

  useEffect(
    () =>
      alConfirmar(({ pendiente, fila, directa }) => {
        if (pendiente.set_id !== vivo.current.serie.id) return;
        // Vale la última respuesta: corregir el RPE puede hacer que deje de serlo.
        record.current =
          directa && fila.es_record && fila.e1rm != null && fila.mejor_e1rm_anterior != null
            ? { set_id: fila.id, e1rm: fila.e1rm, anterior: fila.mejor_e1rm_anterior }
            : null;
      }),
    []
  );

  const cerrarAviso = useCallback(() => {
    setAviso(null);
    avanzar();
  }, [avanzar]);

  // Salir de la pantalla o de la app también guarda.
  useEffect(() => {
    const alOcultar = () => {
      if (document.visibilityState === "hidden") guardar();
    };
    document.addEventListener("visibilitychange", alOcultar);
    window.addEventListener("pagehide", guardar);
    return () => {
      document.removeEventListener("visibilitychange", alOcultar);
      window.removeEventListener("pagehide", guardar);
      clearTimeout(relojAvanzar.current);
      guardar();
    };
  }, [guardar]);

  return {
    serie,
    valores,
    /** Cambia cada vez que hay que empezar los campos de cero. */
    vuelta,
    cambiar,
    invalidar,
    elegir,
    borrar,
    soltarCampo: contarParaAvanzar,
    /** El Récord que hay que mostrar ahora, antes de pasar a la serie que sigue. */
    aviso,
    cerrarAviso,
  };
}
