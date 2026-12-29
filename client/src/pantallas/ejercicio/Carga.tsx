import { discosPorLado, textoDiscos } from "../../piezas/discos";
import { Barra, Lastre, Mancuerna, Pila } from "../../piezas/Implemento";
import type { ProgramExerciseDetail } from "../../types";

type ConImplemento = Pick<ProgramExerciseDetail, "implemento" | "barra_kg">;

/** Cuánto suman − y +: el salto mínimo de cada implemento. */
export const pasoDePeso = ({ implemento, barra_kg }: ConImplemento): number =>
  barra_kg != null ? 5 : implemento === "mancuerna" ? 1 : 1.25;

/** Dibuja lo que hay que armar. Sin dibujo queda solo el peso: barra W, Smith, nombre libre, o
 *  un peso que no se arma con los discos que hay. */
export function Carga({ ej, kg, objetivo }: { ej: ConImplemento; kg: number; objetivo: number | null }) {
  if (ej.barra_kg != null) {
    const lado = discosPorLado(kg, ej.barra_kg);
    return (
      <div className={`implemento${lado ? "" : " implemento--no"}`}>
        <Barra lado={lado ?? []} />
        {/* El dibujo ya lo muestra: escrito va solo para el lector de pantalla. */}
        <p className="solo-lector">{lado ? textoDiscos(lado, ej.barra_kg) : null}</p>
      </div>
    );
  }
  const dibujo =
    ej.implemento === "mancuerna" ? (
      <Mancuerna kg={kg} />
    ) : ej.implemento === "polea" || ej.implemento === "maquina" ? (
      <Pila kg={kg} max={Math.max(60, (objetivo ?? 0) * 1.6)} />
    ) : ej.implemento === "peso_corporal" ? (
      <Lastre kg={kg} />
    ) : null;
  return dibujo ? <div className="implemento">{dibujo}</div> : null;
}
