// La hoja abierta vive en la dirección (?hoja=trac:2026-01-31): así el botón de volver la
// cierra, sobrevive a recargar y un enlace puede llegar con la hoja puesta.
import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

export interface HojaAbierta {
  tipo: string;
  valor: string | null;
}

export function useHoja() {
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();

  const crudo = new URLSearchParams(search).get("hoja");
  const [tipo, ...resto] = crudo?.split(":") ?? [];
  const hoja: HojaAbierta | null = tipo ? { tipo, valor: resto.join(":") || null } : null;

  const abrir = useCallback(
    (nueva: string, valor?: string | number) => {
      const params = new URLSearchParams(search);
      params.set("hoja", valor == null ? nueva : `${nueva}:${valor}`);
      // Dejar los dos puntos a la vista: la dirección se lee mejor.
      const direccion = `${pathname}?${params.toString().replace(/%3A/g, ":")}`;
      navigate(direccion, { state: { hojaDesdeApp: true }, preventScrollReset: true });
    },
    [navigate, pathname, search]
  );

  const cerrar = useCallback(() => {
    // Abierta con un toque: volver, para no dejar una entrada de más en el historial.
    if ((state as { hojaDesdeApp?: boolean } | null)?.hojaDesdeApp) {
      navigate(-1);
      return;
    }
    const params = new URLSearchParams(search);
    params.delete("hoja");
    const quedan = params.toString();
    navigate(pathname + (quedan ? `?${quedan}` : ""), { replace: true, preventScrollReset: true });
  }, [navigate, pathname, search, state]);

  return { hoja, abrir, cerrar };
}
