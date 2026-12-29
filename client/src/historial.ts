// El e1RM de un básico, sesión por sesión. Sale de la progresión que ya da el server.
import type { ProgresionEjercicio, ProgresionEjercicioSerie } from "./types";

export interface SesionConE1rm {
  fecha: string;
  y: number;
  serie: ProgresionEjercicioSerie;
}

/** La mejor serie de cada sesión. Solo cuentan las de confianza alta (ADR 0002). */
export function mejoresPorSesion({ sesiones }: Pick<ProgresionEjercicio, "sesiones">): SesionConE1rm[] {
  return sesiones.flatMap(({ fecha, series }) => {
    let mejor: SesionConE1rm | null = null;
    for (const serie of series) {
      if (serie.e1rm == null || serie.e1rm_confianza !== "alta") continue;
      if (!mejor || serie.e1rm > mejor.y) mejor = { fecha, y: serie.e1rm, serie };
    }
    return mejor ? [mejor] : [];
  });
}

/** Dónde está el mejor histórico. Si se igualó, la vez más reciente, como en /api/stats. */
export function indiceDelMejor(puntos: SesionConE1rm[]): number {
  let mejor = 0;
  puntos.forEach((p, i) => {
    if (p.y >= puntos[mejor].y) mejor = i;
  });
  return mejor;
}
