import { useEffect } from "react";
import { useConnectivity } from "../connectivity";
import { enviarPendientes } from "./registro";

/** Envía lo pendiente al abrir la app, al reconectar y al volver a primer plano. */
export function useEnvio(): void {
  const { status } = useConnectivity();
  useEffect(() => {
    if (status !== "offline") void enviarPendientes();
  }, [status]);

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === "visible") void enviarPendientes();
    };
    const alReconectar = () => void enviarPendientes();
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("online", alReconectar);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("online", alReconectar);
    };
  }, []);
}
