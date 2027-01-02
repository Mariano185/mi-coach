import { Suspense, lazy } from "react";
import { Outlet, useMatches } from "react-router-dom";
import { useHoja } from "../hojas/useHoja";
import { Avisos } from "../piezas/avisar";
import { Icono, type NombreIcono } from "../piezas/Icono";
import { usePrecarga } from "../registro/precarga";
import { useEnvio } from "../registro/useEnvio";
import { SeriesRechazadas, SinConexion, SinLugar } from "./Avisos";
import { hojas } from "./porPartes";
import { rutas } from "./rutas";
import { Enlace } from "./transicion";

const Hojas = lazy(async () => ({ default: (await hojas()).Hojas }));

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
  /** La pantalla necesita más lugar. "telefono": sin navegación abajo. "todo": tampoco al costado. */
  sinNavegacion?: "telefono" | "todo";
}

// Navegación por secciones: abajo en el teléfono, al costado en escritorio.
export function Marco() {
  const { hoja, abrir } = useHoja();
  useEnvio();
  usePrecarga();
  const sinNavegacion = useMatches()
    .map((m) => (m.handle as PedidoAlMarco | undefined)?.sinNavegacion)
    .find(Boolean);
  return (
    <div className={sinNavegacion === "todo" ? "marco marco--solo" : "marco"}>
      {sinNavegacion === "todo" ? null : (
        <nav className="riel" aria-label="Secciones">
          <p className="marca">Mi Coach</p>
          {enlaces}
          <button type="button" onClick={() => abrir("ajustes")}>
            <Icono n="ajustes" />
            <span>Ajustes</span>
          </button>
        </nav>
      )}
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
      {sinNavegacion ? null : (
        <nav className="abajo" aria-label="Secciones">
          {enlaces}
        </nav>
      )}
      <Avisos />
      {hoja ? (
        <Suspense>
          <Hojas />
        </Suspense>
      ) : null}
    </div>
  );
}
