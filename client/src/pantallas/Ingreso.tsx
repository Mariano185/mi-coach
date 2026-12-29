import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, ErrorHttp, isNetworkError } from "../api";
import { setAuthedFlag } from "../authState";
import { traducirRuta } from "../marco/rutas";
import { useIr } from "../marco/transicion";
import type { Disco } from "../piezas/discos";
import { Barra } from "../piezas/Implemento";

// Cada letra carga un disco, hasta llenar la barra.
const CARGA: Disco[] = [20, 20, 15, 10, 5, 2.5];

function explicar(e: unknown): string {
  if (isNetworkError(e)) return "No hay conexión con el server. Probá de nuevo.";
  if (e instanceof ErrorHttp && e.status === 401) return "La contraseña no es correcta.";
  return `No se pudo entrar: ${(e as Error).message}`;
}

export function Ingreso() {
  const [clave, setClave] = useState("");
  const [falla, setFalla] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);
  const [configurada, setConfigurada] = useState(true);
  const campo = useRef<HTMLInputElement>(null);
  const ir = useIr();
  const [params] = useSearchParams();
  const destino = traducirRuta(params.get("next"));

  useEffect(() => {
    let cancelado = false;
    api
      .authStatus()
      .then((s) => {
        if (cancelado) return;
        setConfigurada(s.password_configured);
        if (s.authenticated) ir(destino, "adelante", { replace: true });
      })
      .catch(() => {}); // sin respuesta igual se puede probar: el error sale al entrar
    return () => {
      cancelado = true;
    };
  }, [ir, destino]);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (entrando || !clave) return;
    setEntrando(true);
    setFalla(null);
    try {
      await api.login(clave);
      setAuthedFlag(true);
      ir(destino, "adelante", { replace: true });
    } catch (e) {
      setFalla(explicar(e));
      setEntrando(false);
      campo.current?.select();
    }
  }

  const lado = CARGA.slice(0, clave.length);
  return (
    <main className="tarima ingreso">
      <div className="ingreso__barra">
        <Barra lado={lado} />
        <Barra lado={lado} />
      </div>
      <form onSubmit={entrar}>
        <h1>Mi Coach</h1>
        {configurada ? (
          <>
            <label className="campo">
              <span>Contraseña</span>
              <input
                ref={campo}
                type="password"
                autoComplete="current-password"
                autoFocus
                value={clave}
                aria-invalid={falla != null}
                onChange={(e) => setClave(e.target.value)}
              />
            </label>
            {falla ? (
              <p className="falla" role="alert">
                {falla}
              </p>
            ) : null}
            <button type="submit" className="boton boton--ancho" disabled={entrando || !clave}>
              {entrando ? "Entrando…" : "Entrar"}
            </button>
          </>
        ) : (
          <p className="ingreso__aviso">
            El server todavía no tiene una contraseña. Definí <code>AUTH_PASSWORD</code>, reinicialo y
            recargá esta página.
          </p>
        )}
      </form>
    </main>
  );
}
