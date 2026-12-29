import { useEffect, useState } from "react";
import { registerSW } from "virtual:pwa-register";
import { useConnectivity } from "../connectivity";
import { num } from "../numero";
import { descartarRechazo, usePersiste, useRegistro, type Rechazada } from "../registro/registro";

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

function loCargado({ cambios }: Rechazada): string {
  const partes = [
    cambios.real_peso != null && `${num(cambios.real_peso)} kg`,
    cambios.real_reps != null && `${num(cambios.real_reps)} reps`,
    cambios.real_rpe != null && `RPE ${num(cambios.real_rpe)}`,
  ].filter(Boolean);
  return partes.length ? partes.join(", ") : "un dato borrado";
}

// Series que el server no aceptó. Quedan a la vista hasta que el atleta las descarta: hay que
// volver a cargarlas o avisarle al coach.
export function SeriesRechazadas() {
  const { rechazadas } = useRegistro();
  return (
    <div role="alert">
      {rechazadas.map((r) => (
        <div key={r.id} className="franja franja--mal">
          <span>
            No se pudo guardar <b>{r.ejercicio}, serie {r.n_serie}</b> ({loCargado(r)}): {r.motivo}.
          </span>
          <button type="button" onClick={() => descartarRechazo(r.id)}>
            Entendido
          </button>
        </div>
      ))}
    </div>
  );
}

// Modo privado o teléfono sin espacio: lo pendiente está solo en memoria.
export function SinLugar() {
  const persiste = usePersiste();
  const { pendientes } = useRegistro();
  if (persiste || pendientes.length === 0) return null;
  return (
    <div className="franja franja--mal" role="alert">
      <span>El teléfono no deja guardar datos. No cierres la app hasta tener conexión.</span>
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
