// Deja el programa disponible sin señal: con conexión, baja la última semana entera y después
// el resto de su mesociclo, sin que haga falta haber abierto cada pantalla. El service worker
// guarda cada respuesta (vite.config.ts) y SWR la tiene lista para mostrar.
import { useEffect } from "react";
import { mutate } from "swr";
import { useConnectivity } from "../connectivity";
import { swrFetcher, swrKeys } from "../swr";
import { ultimaCreada } from "./lecturas";
import type { ProgramDayDetail, ProgramWeek, ProgramWeekDetail } from "../types";

async function bajar<T>(clave: string): Promise<T> {
  const dato = await swrFetcher<T>(clave);
  await mutate(clave, dato, { revalidate: false });
  return dato;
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

async function precargar(cancelado: () => boolean): Promise<void> {
  await serviceWorkerListo();
  if (cancelado()) return;
  const [semanas] = await Promise.all([
    bajar<ProgramWeek[]>(swrKeys.programWeeks()),
    bajar(swrKeys.mesociclos()),
    bajar(swrKeys.programHoy()),
  ]);
  const ultima = ultimaCreada(semanas);
  if (!ultima) return;
  const delMesociclo = semanas
    .filter((s) => s.mesociclo_id === ultima.mesociclo_id)
    .sort((a, b) => b.id - a.id);

  for (const { id } of delMesociclo) {
    if (cancelado()) return;
    const semana = await bajar<ProgramWeekDetail>(swrKeys.programWeek(id));
    await bajar(swrKeys.programVolumen(id));
    for (const d of semana.days) {
      if (cancelado()) return;
      const dia = await bajar<ProgramDayDetail>(swrKeys.programDay(d.id));
      for (const e of dia.exercises) {
        if (cancelado()) return;
        await bajar(swrKeys.programExercise(e.id));
        if (id === ultima.id && e.exercise_id != null) await bajar(swrKeys.progresion(e.exercise_id));
      }
    }
  }
}

export function usePrecarga(): void {
  const { status } = useConnectivity();
  useEffect(() => {
    if (status !== "online") return;
    let cancelado = false;
    // Si se corta a mitad de camino, lo que ya bajó queda y se retoma al reconectar.
    precargar(() => cancelado).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [status]);
}
