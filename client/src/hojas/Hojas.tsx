import { HojaAjustes } from "./HojaAjustes";
import { HojaTrac } from "./HojaTrac";
import { useHoja } from "./useHoja";

// La hoja que pide la dirección, sobre cualquier pantalla del marco.
export function Hojas() {
  const { hoja, cerrar } = useHoja();
  switch (hoja?.tipo) {
    case "ajustes":
      return <HojaAjustes onCerrar={cerrar} />;
    case "trac":
      return <HojaTrac key={hoja.valor} fecha={hoja.valor} onCerrar={cerrar} />;
    default:
      return null;
  }
}
