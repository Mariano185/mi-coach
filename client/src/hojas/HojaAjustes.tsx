import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { setAuthedFlag } from "../authState";
import { rutas } from "../marco/rutas";
import { Icono } from "../piezas/Icono";
import { useRegistro } from "../registro/registro";
import { elegirTema, useTema, type Tema } from "../tema";
import { Hoja } from "./Hoja";

const TEMAS: Array<[Tema, string]> = [
  ["auto", "Automático"],
  ["claro", "Claro"],
  ["oscuro", "Oscuro"],
];

export function HojaAjustes({ onCerrar }: { onCerrar: () => void }) {
  const tema = useTema();
  const { pendientes } = useRegistro();
  const navigate = useNavigate();

  async function salir() {
    setAuthedFlag(false); // primero y siempre, aunque el POST falle
    try {
      await api.logout();
    } catch {
      // sin conexión igual se sale: la próxima entrada pide la contraseña
    }
    navigate(rutas.ingreso, { replace: true });
  }

  return (
    <Hoja titulo="Ajustes" onCerrar={onCerrar}>
      <div className="ajuste">
        <h3 id="ajuste-tema">Tema</h3>
        <div className="segmento segmento--ancho" role="group" aria-labelledby="ajuste-tema">
          {TEMAS.map(([valor, nombre]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={tema === valor}
              onClick={() => elegirTema(valor)}
            >
              {nombre}
            </button>
          ))}
        </div>
        <p className="tenue">Automático sigue al sistema.</p>
      </div>
      {pendientes.length > 0 ? (
        <p>
          Hay {pendientes.length} {pendientes.length === 1 ? "cambio" : "cambios"} de tus series solo en
          este teléfono. Se envían cuando haya conexión y la sesión esté abierta.
        </p>
      ) : null}
      <button type="button" className="boton boton--secundario boton--ancho" onClick={salir}>
        <Icono n="salir" t={20} />
        Cerrar sesión
      </button>
    </Hoja>
  );
}
