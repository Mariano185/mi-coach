import { useState } from "react";
import { fechaPasada, hoyLocal } from "../fecha";

/** Fecha de hoy o anterior. Al escribir el año con el teclado pasa por "0002" y "0020": eso se
 *  muestra sin avisar, porque cambiar el valor en el medio cortaría lo que se está escribiendo. */
export function CampoFecha({
  valor,
  onCambio,
  disabled,
}: {
  valor: string;
  onCambio: (fecha: string) => void;
  disabled?: boolean;
}) {
  const [aMedias, setAMedias] = useState<string | null>(null);
  return (
    <input
      type="date"
      value={aMedias ?? valor}
      max={hoyLocal()}
      disabled={disabled}
      onChange={(e) => {
        const fecha = e.target.value;
        if (!fecha) return;
        const vale = fechaPasada(fecha) === fecha;
        setAMedias(vale ? null : fecha);
        if (vale && fecha !== valor) onCambio(fecha);
      }}
      onBlur={() => setAMedias(null)}
    />
  );
}
