import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api, isNetworkError } from "../api";
import { hasRecentAuth, setAuthedFlag } from "../authState";
import { rutas } from "./rutas";

export function RequiereSesion({ children }: { children: React.ReactNode }) {
  const location = useLocation();

  // Con evidencia de una sesión reciente mostramos la app sin esperar al server. Sin conexión
  // es lo único que vamos a tener; con conexión, la verificación de abajo corrige enseguida.
  const [estado, setEstado] = useState<"verificando" | "ok" | "no">(() =>
    hasRecentAuth() ? "ok" : "verificando"
  );

  useEffect(() => {
    let cancelado = false;
    api
      .authStatus()
      .then((s) => {
        if (cancelado) return;
        setAuthedFlag(s.authenticated);
        setEstado(s.authenticated ? "ok" : "no");
      })
      .catch((e) => {
        if (cancelado) return;
        // Sin respuesta del server no sabemos si la sesión vale: si hubo una reciente, pasa.
        setEstado(isNetworkError(e) && hasRecentAuth() ? "ok" : "no");
      });
    return () => {
      cancelado = true;
    };
  }, []);

  if (estado === "verificando") {
    return (
      <main className="pagina">
        <p className="tenue">Cargando…</p>
      </main>
    );
  }
  if (estado === "no") {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`${rutas.ingreso}?next=${next}`} replace />;
  }
  return <>{children}</>;
}
