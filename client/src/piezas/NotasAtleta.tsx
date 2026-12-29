import { guardarDia } from "../registro/lecturas";
import type { ProgramDayDetail } from "../types";
import { useGuardarAlSalir } from "./useGuardarAlSalir";

/** Lo que el atleta le cuenta al coach de un día. Son las mismas en el día y en su resumen. */
export function NotasAtleta({
  dia,
  etiqueta,
  placeholder,
}: {
  dia: Pick<ProgramDayDetail, "id" | "notas_atleta">;
  etiqueta: string;
  placeholder: string;
}) {
  const campo = useGuardarAlSalir(
    dia.notas_atleta,
    (notas_atleta) => guardarDia(dia.id, { notas_atleta }),
    "No se guardaron tus notas. Probá de nuevo con conexión."
  );
  return (
    <label className="campo">
      <span>{etiqueta}</span>
      <textarea rows={3} placeholder={placeholder} {...campo} />
    </label>
  );
}
