import { useConnectivity } from "../connectivity";
import { Icono } from "../piezas/Icono";
import { useRegistro } from "./registro";

// Dónde está lo último que se cargó: en el server o, todavía, solo en el teléfono.
export function EstadoGuardado() {
  const { pendientes } = useRegistro();
  const { status } = useConnectivity();
  if (pendientes.length === 0) {
    return (
      <span className="guardado" role="status">
        <Icono n="check" t={18} /> Guardado
      </span>
    );
  }
  const enCamino = status !== "offline" && pendientes[0].intentos === 0;
  return enCamino ? (
    <span className="guardado guardado--enviando" role="status">
      <Icono n="nube" t={18} /> Guardando…
    </span>
  ) : (
    <span className="guardado guardado--telefono" role="status">
      <Icono n="telefono" t={18} /> En el teléfono
    </span>
  );
}
