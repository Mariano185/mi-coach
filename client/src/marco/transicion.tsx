// Cambio de pantalla con View Transitions, como mejora progresiva: sin soporte del navegador
// o con movimiento reducido, la navegación es inmediata. `data-dir` en <html> le dice al CSS
// (estilos/marco.css) hacia dónde se mueve.
import { useCallback, useSyncExternalStore } from "react";
import { NavLink, useNavigate, type NavigateOptions, type NavLinkProps } from "react-router-dom";

export type Direccion = "adelante" | "atras" | "plano";

const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)");
export const reducido = (): boolean => movimientoReducido.matches;

const marcar = (dir: Direccion | "ninguna") => {
  document.documentElement.dataset.dir = dir;
};

// react-router numera las entradas del historial; comparando se sabe si es volver o avanzar.
const posicion = (): number => (window.history.state as { idx?: number } | null)?.idx ?? 0;
let ultima = posicion();

// Se registra antes de crear el router, para marcar la dirección antes de que él cambie la pantalla.
export function escucharHistorial(): void {
  window.addEventListener("popstate", (e) => {
    const ahora = posicion();
    // El gesto de volver de Safari ya trae su propia animación.
    marcar(e.hasUAVisualTransition ? "ninguna" : ahora < ultima ? "atras" : "adelante");
    ultima = ahora;
  });
}

// La llama la raíz de la app en cada cambio de dirección.
export function anotarPosicion(): void {
  ultima = posicion();
}

function preparar(dir: Direccion): boolean {
  marcar(dir);
  return !reducido();
}

export function useIr() {
  const navigate = useNavigate();
  return useCallback(
    (a: string, dir: Direccion = "adelante", opciones?: NavigateOptions) =>
      navigate(a, { ...opciones, viewTransition: preparar(dir) }),
    [navigate]
  );
}

function suscribirMovimiento(avisar: () => void) {
  movimientoReducido.addEventListener("change", avisar);
  return () => movimientoReducido.removeEventListener("change", avisar);
}

export function Enlace({ dir = "adelante", onClick, ...resto }: NavLinkProps & { dir?: Direccion }) {
  const sinMovimiento = useSyncExternalStore(suscribirMovimiento, reducido);
  return (
    <NavLink
      {...resto}
      viewTransition={!sinMovimiento}
      onClick={(e) => {
        onClick?.(e);
        preparar(dir);
      }}
    />
  );
}
