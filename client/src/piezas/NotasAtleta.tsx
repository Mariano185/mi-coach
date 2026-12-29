import { useEffect, useRef, useState } from "react";
import { mutate } from "swr";
import { api } from "../api";
import { swrKeys } from "../swr";
import type { ProgramDayDetail } from "../types";
import { avisar } from "./avisar";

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
  // Mientras se escribe manda lo escrito; si no, lo guardado.
  const [texto, setTexto] = useState<string | null>(null);
  const vivo = useRef({ texto, dia });
  vivo.current = { texto, dia };

  async function guardar() {
    const { texto, dia } = vivo.current;
    const notas_atleta = texto?.trim() || null;
    if (texto === null || notas_atleta === dia.notas_atleta) return;
    try {
      await api.updateProgramDay(dia.id, { notas_atleta });
      await mutate(swrKeys.programDay(dia.id));
      // Si mientras tanto siguió escribiendo, eso todavía no se guardó.
      setTexto((ahora) => (ahora === texto ? null : ahora));
    } catch {
      avisar("No se guardaron tus notas. Probá de nuevo con conexión.", "error");
    }
  }

  // En iOS, tocar un botón o salir de la app no siempre le saca el foco al campo.
  useEffect(() => {
    const alOcultar = () => {
      if (document.visibilityState === "hidden") void guardar();
    };
    document.addEventListener("visibilitychange", alOcultar);
    return () => {
      document.removeEventListener("visibilitychange", alOcultar);
      void guardar();
    };
  }, []);

  return (
    <label className="campo">
      <span>{etiqueta}</span>
      <textarea
        rows={3}
        placeholder={placeholder}
        value={texto ?? dia.notas_atleta ?? ""}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => void guardar()}
      />
    </label>
  );
}
