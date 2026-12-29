import { useEffect } from "react";
import {
  Navigate,
  Outlet,
  ScrollRestoration,
  createBrowserRouter,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { Cuerpo } from "../pages/Cuerpo";
import { Dashboard } from "../pages/Dashboard";
import { Login } from "../pages/Login";
import { Nutricion } from "../pages/Nutricion";
import { ProgramIndexRedirect, Programs } from "../pages/Programs";
import { DayView } from "../pages/program/DayView";
import { WeekView } from "../pages/program/WeekView";
import { Resumen } from "../pantallas/Resumen";
import { Ejercicio } from "../pantallas/ejercicio/Ejercicio";
import { VersionNueva } from "./Avisos";
import { Marco, type PedidoAlMarco } from "./Marco";
import { RequiereSesion } from "./RequiereSesion";
import { rutas, traducirRuta } from "./rutas";
import { anotarPosicion } from "./transicion";

function Raiz() {
  const location = useLocation();
  useEffect(anotarPosicion, [location]);
  return (
    <>
      <VersionNueva />
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

function RutaVieja() {
  const { pathname, search } = useLocation();
  return <Navigate to={traducirRuta(pathname + search)} replace />;
}

// El Trac era una pantalla y ahora es una hoja: se abre para la misma fecha, sobre la
// pantalla a la que el enlace viejo iba a volver.
function TracViejo() {
  const [params] = useSearchParams();
  const fecha = params.get("fecha");
  const destino = traducirRuta(params.get("returnTo")).split(/[?#]/)[0];
  return <Navigate to={`${destino}?hoja=trac${fecha ? `:${fecha}` : ""}`} replace />;
}

function NoEncontrada() {
  return (
    <div className="pagina">
      <div className="cabecera">
        <div>
          <h1>No encontramos esa página</h1>
          <p>Elegí una sección para seguir.</p>
        </div>
      </div>
    </div>
  );
}

function ErrorInesperado() {
  return (
    <main className="pagina">
      <div className="cabecera">
        <div>
          <h1>Algo falló</h1>
          <p>No se pudo mostrar esta pantalla.</p>
        </div>
      </div>
      <button type="button" className="boton" onClick={() => location.assign(rutas.hoy)}>
        Volver a Hoy
      </button>
    </main>
  );
}

// Pantallas que todavía usan el tema anterior.
function Forge() {
  return (
    <div className="forge">
      <div className="app">
        <Outlet />
      </div>
    </div>
  );
}

export const crearRouter = () =>
  createBrowserRouter([
    {
      element: <Raiz />,
      errorElement: <ErrorInesperado />,
      children: [
        { path: "/", element: <Navigate to={rutas.hoy} replace /> },
        { path: "/dashboard", element: <RutaVieja /> },
        { path: "/weight", element: <RutaVieja /> },
        { path: "/programs/*", element: <RutaVieja /> },
        { path: "/trac", element: <TracViejo /> },
        { path: rutas.ingreso, element: <Login /> },
        {
          element: (
            <RequiereSesion>
              <Marco />
            </RequiereSesion>
          ),
          children: [
            {
              element: <Forge />,
              children: [
                { path: rutas.hoy, element: <Dashboard /> },
                { path: rutas.nutricion, element: <Nutricion /> },
                { path: rutas.cuerpo, element: <Cuerpo /> },
                {
                  path: rutas.programa,
                  element: <Programs />,
                  children: [
                    { index: true, element: <ProgramIndexRedirect /> },
                    { path: "semanas/:weekId", element: <WeekView /> },
                    { path: "dias/:dayId", element: <DayView /> },
                  ],
                },
              ],
            },
            {
              path: "/programa/dias/:dayId/ejercicios/:exerciseId",
              element: <Ejercicio />,
              handle: { sinNavegacion: "telefono" } satisfies PedidoAlMarco,
            },
            {
              path: "/programa/dias/:dayId/resumen",
              element: <Resumen />,
              handle: { sinNavegacion: "todo" } satisfies PedidoAlMarco,
            },
            { path: "*", element: <NoEncontrada /> },
          ],
        },
      ],
    },
  ]);
