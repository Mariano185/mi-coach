// Aviso corto que se va solo: confirma algo que ya se ve hecho o cuenta por qué falló.
import { useSyncExternalStore } from "react";
import { Icono } from "./Icono";

interface Aviso {
  id: number;
  texto: string;
  tipo: "ok" | "error";
}

const DURACION_MS = { ok: 2600, error: 6000 };
let actual: Aviso | null = null;
let reloj: ReturnType<typeof setTimeout> | undefined;
const oyentes = new Set<() => void>();

function poner(aviso: Aviso | null) {
  actual = aviso;
  oyentes.forEach((f) => f());
}

export function avisar(texto: string, tipo: Aviso["tipo"] = "ok"): void {
  clearTimeout(reloj);
  poner({ id: (actual?.id ?? 0) + 1, texto, tipo });
  reloj = setTimeout(() => poner(null), DURACION_MS[tipo]);
}

/** Va una vez en el marco. La región existe siempre: así el lector de pantalla anuncia el texto. */
export function Avisos() {
  const aviso = useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => {
        oyentes.delete(f);
      };
    },
    () => actual
  );
  return (
    <div role="status">
      {aviso ? (
        <p key={aviso.id} className={`aviso aviso--${aviso.tipo}`}>
          <Icono n={aviso.tipo === "ok" ? "check" : "cerrar"} t={18} />
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}
