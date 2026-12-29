import { useEffect, useRef, useState } from "react";
import { avisar } from "./avisar";

/** Un campo de texto que se guarda al dejarlo, y solo si cambió. Mientras se edita manda lo
 *  escrito; si no, lo guardado. Si falla avisa y conserva lo escrito. */
export function useGuardarAlSalir(
  guardado: string | null,
  guardar: (valor: string | null) => Promise<unknown>,
  falla: string
) {
  const [escrito, setEscrito] = useState<string | null>(null);
  const vivo = useRef({ escrito, guardado, guardar });
  vivo.current = { escrito, guardado, guardar };
  const enviando = useRef<string | null>(null);

  async function salir() {
    const { escrito, guardado, guardar } = vivo.current;
    // Tocar un enlace saca el foco y enseguida desmonta: es el mismo cambio dos veces.
    if (escrito === null || escrito === enviando.current) return;
    enviando.current = escrito;
    const valor = escrito.trim() || null;
    try {
      if (valor !== guardado) await guardar(valor);
      // Si mientras tanto siguió escribiendo, eso todavía no se guardó.
      setEscrito((ahora) => (ahora === escrito ? null : ahora));
    } catch {
      avisar(falla, "error");
    } finally {
      enviando.current = null;
    }
  }

  // En iOS, tocar un botón o salir de la app no siempre le saca el foco al campo.
  useEffect(() => {
    const alOcultar = () => {
      if (document.visibilityState === "hidden") void salir();
    };
    document.addEventListener("visibilitychange", alOcultar);
    return () => {
      document.removeEventListener("visibilitychange", alOcultar);
      void salir();
    };
  }, []);

  return {
    value: escrito ?? guardado ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setEscrito(e.target.value),
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      // Una fecha a medio escribir llega vacía: no es lo mismo que haberla borrado.
      if (e.target.validity.badInput) setEscrito(null);
      else void salir();
    },
  };
}
