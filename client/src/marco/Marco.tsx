import { Outlet, useMatches } from "react-router-dom";
import { Hojas } from "../hojas/Hojas";
import { useHoja } from "../hojas/useHoja";
import { Avisos } from "../piezas/avisar";
import { Icono, type NombreIcono } from "../piezas/Icono";
import { usePrecarga } from "../registro/precarga";
import { useEnvio } from "../registro/useEnvio";
import { SeriesRechazadas, SinConexion, SinLugar } from "./Avisos";
import { rutas } from "./rutas";
import { Enlace } from "./transicion";

const SECCIONES: Array<{ a: string; nombre: string; icono: NombreIcono }> = [
  { a: rutas.hoy, nombre: "Hoy", icono: "hoy" },
  { a: rutas.programa, nombre: "Programa", icono: "programa" },
  { a: rutas.nutricion, nombre: "Nutrición", icono: "nutricion" },
  { a: rutas.cuerpo, nombre: "Cuerpo", icono: "cuerpo" },
];

const enlaces = SECCIONES.map(({ a, nombre, icono }) => (
  <Enlace key={a} to={a} dir="plano">
    <Icono n={icono} />
    <span>{nombre}</span>
  </Enlace>
));

/** Lo que una ruta le pide al marco (`handle` en rutasApp.tsx). */
export interface PedidoAlMarco {
  /** Sin navegación en el teléfono: la pantalla necesita todo el alto. */
  sinAbajo?: boolean;
}

// Navegación por secciones: abajo en el teléfono, al costado en escritorio.
export function Marco() {
  const { abrir } = useHoja();
  useEnvio();
  usePrecarga();
  const sinAbajo = useMatches().some((m) => (m.handle as PedidoAlMarco | undefined)?.sinAbajo);
  return (
    <div className="marco">
      <nav className="riel" aria-label="Secciones">
        <p className="marca">Mi Coach</p>
        {enlaces}
        <button type="button" onClick={() => abrir("ajustes")}>
          <Icono n="ajustes" />
          <span>Ajustes</span>
        </button>
      </nav>
      <div className="marco__contenido">
        <div className="franjas">
          <SinConexion />
          <SinLugar />
          <SeriesRechazadas />
        </div>
        <main>
          <Outlet />
        </main>
      </div>
      {sinAbajo ? null : (
        <nav className="abajo" aria-label="Secciones">
          {enlaces}
        </nav>
      )}
      <Avisos />
      <Hojas />
    </div>
  );
}
