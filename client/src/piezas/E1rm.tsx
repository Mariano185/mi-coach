import { num } from "../numero";
import type { SerieVista } from "../registro/superponer";

type SerieReal = Pick<SerieVista, "real_peso" | "real_reps" | "real_rpe" | "e1rm" | "e1rm_confianza" | "en_telefono">;

// Por qué una serie completa no tiene e1RM. Espeja las reglas de server/src/e1rm-sql.ts (RPE
// mínimo 5, máximo 10 reps proyectadas al fallo): si cambian allá, cambian acá. El número sale
// siempre del server.
export function motivoSinE1rm(s: SerieReal): { corto: string; largo: string } | null {
  if (s.real_peso == null || s.real_reps == null || s.e1rm != null) return null;
  if (s.en_telefono) return { corto: "sin enviar", largo: "El e1RM sale cuando se envía" };
  if (s.real_rpe == null) return { corto: "sin RPE", largo: "Con el RPE sale el e1RM" };
  if (s.real_rpe < 5) return { corto: "RPE < 5", largo: "Con RPE menor a 5 no se puede estimar el e1RM" };
  const alFallo = s.real_reps + 10 - s.real_rpe;
  if (alFallo > 10) {
    return {
      corto: "> 10 reps",
      largo: `Sin e1RM: serían ${num(alFallo)} reps al fallo y la tabla llega a 10`,
    };
  }
  return null;
}

export const CONFIANZA_BAJA = "Confianza baja, por ser RPE menor a 7: no cuenta para tu mejor e1RM";

export function E1rm({ serie }: { serie: SerieReal }) {
  // Con el peso del cuerpo y sin lastre la cuenta da 0: no dice nada.
  if (serie.e1rm) {
    return serie.e1rm_confianza === "baja" ? (
      <span className="e1rm e1rm--baja" title={CONFIANZA_BAJA}>
        {num(serie.e1rm, 1)} <em>baja</em>
      </span>
    ) : (
      <span className="e1rm">{num(serie.e1rm, 1)}</span>
    );
  }
  const motivo = motivoSinE1rm(serie);
  return (
    <span className="e1rm e1rm--no" title={motivo?.largo}>
      {motivo?.corto ?? "—"}
    </span>
  );
}
