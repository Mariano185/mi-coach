// Deja el programa disponible sin señal: con conexión, baja la última semana entera y después
// el resto de su mesociclo, sin que haga falta haber abierto cada pantalla. El service worker
// guarda cada respuesta (vite.config.ts) y SWR la tiene lista para mostrar.
import { useEffect, useRef } from "react";
import { mutate } from "swr";
import { useConnectivity } from "../connectivity";
import { swrFetcher, swrKeys } from "../swr";
import { ultimaCreada } from "./lecturas";
import type { ProgramDayDetail, ProgramWeek, ProgramWeekDetail, Stats } from "../types";

// Las demás conexiones (el navegador abre hasta 6 por server) quedan para lo que pida la pantalla.
const A_LA_VEZ = 4;
// En un gimnasio la señal va y viene: al reconectar no se vuelve a bajar lo que se acaba de bajar.
const VIGENCIA_MS = 10 * 60_000;

/** Lo ya bajado y cuándo. Vive mientras la app está abierta. */
type Bajadas = Map<string, { dato: Promise<unknown>; en: number }>;

/** Baja de a `A_LA_VEZ` y cada dirección una sola vez: un ejercicio se repite en varios días.
 *  La primera que falla corta a las que esperan turno. */
function crearBajador(bajadas: Bajadas, cancelado: () => boolean) {
  let libres = A_LA_VEZ;
  let cortado = false;
  const enEspera: Array<() => void> = [];

  async function pedir<T>(clave: string): Promise<T> {
    if (libres > 0) libres--;
    else await new Promise<void>((turno) => enEspera.push(turno));
    try {
      if (cortado || cancelado()) throw new Error("precarga cortada");
      const dato = await swrFetcher<T>(clave);
      await mutate(clave, dato, { revalidate: false });
      return dato;
    } catch (e) {
      cortado = true;
      bajadas.delete(clave);
      throw e;
    } finally {
      const turno = enEspera.shift();
      if (turno) turno();
      else libres++;
    }
  }

  return function bajar<T>(clave: string): Promise<T> {
    const ya = bajadas.get(clave);
    if (ya && Date.now() - ya.en < VIGENCIA_MS) return ya.dato as Promise<T>;
    const dato = pedir<T>(clave);
    bajadas.set(clave, { dato, en: Date.now() });
    return dato;
  };
}

// Recién instalada, el service worker todavía no controla la página y no guardaría nada.
function serviceWorkerListo(): Promise<void> {
  const sw = navigator.serviceWorker;
  if (!sw || sw.controller) return Promise.resolve();
  return new Promise((listo) => {
    sw.addEventListener("controllerchange", () => listo(), { once: true });
    setTimeout(listo, 10_000);
  });
}

async function precargar(bajadas: Bajadas, cancelado: () => boolean): Promise<void> {
  await serviceWorkerListo();
  const bajar = crearBajador(bajadas, cancelado);
  // Estas dicen si el coach cargó algo nuevo: se leen siempre.
  for (const clave of [swrKeys.programWeeks(), swrKeys.mesociclos(), swrKeys.programHoy()]) {
    bajadas.delete(clave);
  }
  const [semanas] = await Promise.all([
    bajar<ProgramWeek[]>(swrKeys.programWeeks()),
    bajar(swrKeys.mesociclos()),
    bajar(swrKeys.programHoy()),
  ]);
  const ultima = ultimaCreada(semanas);
  if (!ultima) return;

  const bajarSemana = async (id: number) => {
    const [semana] = await Promise.all([
      bajar<ProgramWeekDetail>(swrKeys.programWeek(id)),
      bajar(swrKeys.programVolumen(id)),
    ]);
    await Promise.all(
      semana.days.map(async (d) => {
        const { exercises } = await bajar<ProgramDayDetail>(swrKeys.programDay(d.id));
        await Promise.all(
          exercises.flatMap((e) => [
            bajar(swrKeys.programExercise(e.id)),
            id === ultima.id && e.exercise_id != null ? bajar(swrKeys.progresion(e.exercise_id)) : null,
          ])
        );
      })
    );
  };

  // De a una semana: la última es la que se va a entrenar y tiene que quedar entera primero.
  await bajarSemana(ultima.id);
  // El historial que se abre desde Hoy, aunque esta semana no toque ese básico.
  const { basicos } = await bajar<Stats>(swrKeys.stats());
  await Promise.all(basicos.map((b) => bajar(swrKeys.progresion(b.exercise_id))));
  const delMesociclo = semanas
    .filter((s) => s.mesociclo_id === ultima.mesociclo_id && s.id !== ultima.id)
    .sort((a, b) => b.id - a.id);
  for (const { id } of delMesociclo) await bajarSemana(id);
}

export function usePrecarga(): void {
  const { status } = useConnectivity();
  const bajadas = useRef<Bajadas>(new Map());
  useEffect(() => {
    if (status !== "online") return;
    let cancelado = false;
    // Si se corta a mitad de camino, lo que ya bajó queda y se retoma al reconectar.
    precargar(bajadas.current, () => cancelado).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [status]);
}
