import { HojaAjustes } from "./HojaAjustes";
import { HojaBasico } from "./HojaBasico";
import { HojaCuerpo } from "./HojaCuerpo";
import { HojaIngesta } from "./HojaIngesta";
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
    case "ingesta":
      return <HojaIngesta key={hoja.valor} fecha={hoja.valor} onCerrar={cerrar} />;
    case "cuerpo":
      return <HojaCuerpo key={hoja.valor} fecha={hoja.valor} onCerrar={cerrar} />;
    case "basico":
      return <HojaBasico key={hoja.valor} id={Number(hoja.valor ?? NaN)} onCerrar={cerrar} />;
    default:
      return null;
  }
}
