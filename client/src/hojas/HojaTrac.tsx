import { useState, type CSSProperties } from "react";
import useSWR from "swr";
import { api } from "../api";
import { hoyLocal } from "../fecha";
import { avisar } from "../piezas/avisar";
import { swrKeys } from "../swr";
import { ITEMS_TRAC, TRAC, type ClaveTrac, type ItemTrac } from "../trac";
import type { TracEntry, UpsertTracInput } from "../types";
import { Hoja } from "./Hoja";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
type Valores = Record<ClaveTrac, number | null>;

export function HojaTrac({ fecha: pedida, onCerrar }: { fecha: string | null; onCerrar: () => void }) {
  const [fecha, setFecha] = useState(pedida && FECHA.test(pedida) ? pedida : hoyLocal());
  // Solo lo que se tocó: lo demás sigue siendo lo guardado de esa fecha.
  const [elegidos, setElegidos] = useState<Partial<Valores>>({});
  const [guardando, setGuardando] = useState(false);
  const [falla, setFalla] = useState<string | null>(null);

  // keepPreviousData: false (pisa el global): nunca mostrar el Trac de otra fecha.
  const { data, error, mutate } = useSWR<TracEntry | null>(swrKeys.trac(fecha), {
    keepPreviousData: false,
  });
  // Guardar reemplaza los siete ítems. Sin saber qué había, borraría lo ya cargado.
  const listo = data !== undefined;
  const valores = Object.fromEntries(
    ITEMS_TRAC.map(({ clave }) => [
      clave,
      elegidos[clave] !== undefined ? elegidos[clave] : data?.[clave] ?? null,
    ])
  ) as Valores;
  const cargados = Object.values(valores).filter((v) => v != null).length;

  async function guardar(cerrar: () => void) {
    setGuardando(true);
    setFalla(null);
    try {
      const input: UpsertTracInput = { fecha, ...valores };
      await mutate(api.upsertTrac(input), { revalidate: false });
      avisar("Trac guardado");
      cerrar();
    } catch (e) {
      setFalla(`No se guardó: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Hoja
      titulo="Trac"
      onCerrar={onCerrar}
      pie={(cerrar) => (
        <>
          {falla ? (
            <p className="falla" role="alert">
              {falla}
            </p>
          ) : null}
          <button
            type="button"
            className="boton boton--ancho"
            disabled={guardando || !listo || (cargados === 0 && !data)}
            onClick={() => void guardar(cerrar)}
          >
            {guardando ? "Guardando…" : "Guardar Trac"}
            <span className="boton__cuenta">
              {cargados} de {ITEMS_TRAC.length}
            </span>
          </button>
        </>
      )}
    >
      <label className="campo">
        <span>Fecha</span>
        <input
          type="date"
          value={fecha}
          max={hoyLocal()}
          disabled={guardando}
          onChange={(e) => {
            if (!e.target.value) return;
            setFecha(e.target.value);
            setElegidos({});
            setFalla(null);
          }}
        />
      </label>
      {listo ? (
        <>
          <p className="tenue">
            Más alto es mejor. Tocá de nuevo el mismo valor para dejarlo sin registrar.
          </p>
          {TRAC.map(({ grupo, items }) => (
            <fieldset key={grupo} className="trac" disabled={guardando}>
              <legend>{grupo}</legend>
              {items.map((item) => (
                <Escala
                  key={item.clave}
                  item={item}
                  valor={valores[item.clave]}
                  onCambio={(v) => setElegidos((antes) => ({ ...antes, [item.clave]: v }))}
                />
              ))}
            </fieldset>
          ))}
        </>
      ) : error ? (
        <div role="alert">
          <p>No se pudo leer el Trac de esa fecha.</p>
          <button type="button" className="boton boton--secundario" onClick={() => void mutate()}>
            Reintentar
          </button>
        </div>
      ) : (
        <p className="tenue" role="status">
          Cargando…
        </p>
      )}
    </Hoja>
  );
}

function Escala({
  item,
  valor,
  onCambio,
}: {
  item: ItemTrac;
  valor: number | null;
  onCambio: (v: number | null) => void;
}) {
  return (
    <div className="trac__item" role="group" aria-label={item.nombre}>
      <p>
        <b>{item.nombre}</b>
        <span aria-live="polite">{valor ? item.opciones[valor - 1] : "Sin registrar"}</span>
      </p>
      <div className={valor && valor <= 2 ? "escala escala--baja" : "escala"}>
        {item.opciones.map((texto, i) => {
          const n = i + 1;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={valor === n}
              aria-label={`${n}, ${texto}`}
              className={valor && n <= valor ? "llena" : undefined}
              onClick={() => onCambio(valor === n ? null : n)}
            >
              <i style={{ "--n": n } as CSSProperties} />
              <em>{n}</em>
            </button>
          );
        })}
      </div>
    </div>
  );
}
