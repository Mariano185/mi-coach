import { hoyLocal } from "../fecha";
import { Trac } from "../pages/Trac";
import { Hoja } from "./Hoja";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function HojaTrac({ fecha, onCerrar }: { fecha: string | null; onCerrar: () => void }) {
  return (
    <Hoja titulo="Trac" onCerrar={onCerrar}>
      {(cerrar) => (
        <div className="forge forge--en-hoja">
          <Trac
            fechaInicial={fecha && FECHA.test(fecha) ? fecha : hoyLocal()}
            onGuardado={cerrar}
          />
        </div>
      )}
    </Hoja>
  );
}
