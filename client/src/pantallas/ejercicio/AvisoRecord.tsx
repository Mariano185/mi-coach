import { useEffect, useRef } from "react";
import { num } from "../../numero";
import { Focos } from "../../piezas/Focos";
import type { Record } from "./useCarga";

const DURACION_MS = 5_000;

/** Se cierra solo o tocándolo. */
export function AvisoRecord({
  record,
  ejercicio,
  onCerrar,
}: {
  record: Record;
  ejercicio: string;
  onCerrar: () => void;
}) {
  const seguir = useRef<HTMLButtonElement>(null);
  // Tapa los campos: el teclado tiene que quedar acá y no en lo que está detrás.
  useEffect(() => seguir.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const t = setTimeout(onCerrar, DURACION_MS);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", tecla);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", tecla);
    };
  }, [onCerrar]);
  return (
    <div className="aviso-record" role="alertdialog" aria-labelledby="record-titulo" onClick={onCerrar}>
      <Focos />
      <h2 id="record-titulo">Récord</h2>
      <b>{num(record.e1rm, 1)} kg</b>
      <p>
        Tu mejor e1RM en {ejercicio}. El anterior era {num(record.anterior, 1)} kg.
      </p>
      <button ref={seguir} type="button" className="chato">
        Seguir
      </button>
    </div>
  );
}
