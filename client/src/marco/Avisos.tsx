import { useEffect, useState } from "react";
import { registerSW } from "virtual:pwa-register";
import { useConnectivity } from "../connectivity";

// Fija mientras dure, sin forma de cerrarla: es información de estado. Si se pudiera cerrar y
// después apareciera un peso desactualizado sin explicación, no habría cumplido su función.
export function SinConexion() {
  const { status, recheck } = useConnectivity();
  if (status !== "offline") return null;
  return (
    <div className="franja franja--sin-conexion" role="status">
      <span>Sin conexión. Estás viendo tu rutina guardada.</span>
      <button type="button" onClick={recheck}>
        Reintentar
      </button>
    </div>
  );
}

// Un botón "Actualizar" en vez de recargar solo: con todo el HTML en el precache, activar la
// versión nueva a ciegas puede cambiar los archivos debajo de una página ya abierta, y una
// recarga sorpresiva a mitad de una serie es peor que un aviso.
export function VersionNueva() {
  const [actualizar, setActualizar] = useState<(() => Promise<void>) | null>(null);

  useEffect(() => {
    // Escotilla de emergencia: si algo sale mal en producción, se puede desactivar el
    // registro del service worker sin tocar el resto.
    if (import.meta.env.VITE_PWA_ENABLED === "false") return;
    if (!("serviceWorker" in navigator)) return;

    const activar = registerSW({
      immediate: true,
      onNeedRefresh: () => setActualizar(() => () => activar(true)),
      onRegisteredSW(_url: string, registro: ServiceWorkerRegistration | undefined) {
        if (registro) setInterval(() => void registro.update(), 60 * 60 * 1000);
      },
      onRegisterError(e: unknown) {
        console.error("[pwa] fallo al registrar el service worker", e);
      },
    });

    // En Safari no pregunta nada: lo concede o lo niega según el uso del sitio.
    if (navigator.storage?.persist) void navigator.storage.persist();
  }, []);

  if (!actualizar) return null;
  return (
    <div className="franja" role="status">
      <span>Hay una versión nueva</span>
      <button type="button" onClick={() => void actualizar()}>
        Actualizar
      </button>
      <button type="button" onClick={() => setActualizar(null)}>
        Después
      </button>
    </div>
  );
}
