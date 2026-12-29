import { useEffect, useState } from "react";
import { ErrorHttp } from "../api";
import { rutas } from "../marco/rutas";
import { Enlace } from "../marco/transicion";

// Lo que se ve mientras una lectura no llegó, o si falló y no hay nada guardado para mostrar.
export function SinDatos({ error, reintentar }: { error?: unknown; reintentar: () => void }) {
  // Casi siempre llega enseguida: mostrar "Cargando" de entrada sería un parpadeo.
  const [tarda, setTarda] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTarda(true), 350);
    return () => clearTimeout(t);
  }, []);

  if (!error) {
    return (
      <div className="pagina" role="status">
        {tarda ? <p className="tenue">Cargando…</p> : null}
      </div>
    );
  }
  const noExiste = error instanceof ErrorHttp && error.status === 404;
  return (
    <div className="pagina">
      <div className="cabecera">
        <div>
          <h1>{noExiste ? "Esto ya no está" : "No se pudo cargar"}</h1>
          <p>
            {noExiste
              ? "Puede que el coach lo haya cambiado."
              : "Hace falta conexión para verlo por primera vez."}
          </p>
        </div>
      </div>
      <div className="botones">
        {noExiste ? null : (
          <button type="button" className="boton" onClick={reintentar}>
            Reintentar
          </button>
        )}
        <Enlace to={rutas.programa} dir="atras" className="boton boton--secundario">
          Ir al programa
        </Enlace>
      </div>
    </div>
  );
}
