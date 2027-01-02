import { useEffect } from "react";
import {
  Navigate,
  Outlet,
  ScrollRestoration,
  createBrowserRouter,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { Hoy } from "../pantallas/hoy/Hoy";
import { Ingreso } from "../pantallas/Ingreso";
import { VersionNueva } from "./Avisos";
import { Marco, type PedidoAlMarco } from "./Marco";
import { pantallas } from "./porPartes";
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
        { path: rutas.ingreso, element: <Ingreso /> },
        {
          element: (
            <RequiereSesion>
              <Marco />
            </RequiereSesion>
          ),
          children: [
            { path: rutas.cuerpo, lazy: pantallas.cuerpo },
            { path: rutas.nutricion, lazy: pantallas.nutricion },
            { path: rutas.hoy, element: <Hoy /> },
            { path: rutas.programa, lazy: pantallas.programa },
            { path: "/programa/semanas/:weekId", lazy: pantallas.programa },
            { path: "/programa/dias/:dayId", lazy: pantallas.dia },
            {
              path: "/programa/dias/:dayId/ejercicios/:exerciseId",
              lazy: pantallas.ejercicio,
              handle: { sinNavegacion: "telefono" } satisfies PedidoAlMarco,
            },
            {
              path: "/programa/dias/:dayId/resumen",
              lazy: pantallas.resumen,
              handle: { sinNavegacion: "todo" } satisfies PedidoAlMarco,
            },
            { path: "*", element: <NoEncontrada /> },
          ],
        },
      ],
    },
  ]);
