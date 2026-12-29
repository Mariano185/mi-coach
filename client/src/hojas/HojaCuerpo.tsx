import { useState } from "react";
import useSWR, { mutate as mutarClave } from "swr";
import { api } from "../api";
import { fechaPasada, hoyLocal } from "../fecha";
import { mediciones, PERIMETROS, type ClavePerimetro } from "../perimetros";
import { num } from "../numero";
import { avisar } from "../piezas/avisar";
import { Dial } from "../piezas/Dial";
import { Paso } from "../piezas/Paso";
import { swrKeys } from "../swr";
import type { RegistroCorporal } from "../types";
import { Hoja } from "./Hoja";

type Clave = "peso_kg" | ClavePerimetro;
type Escrito = Partial<Record<Clave, number | null>> & { notas?: string };

const PESO = { min: 20, max: 300 };
const PERIMETRO = { min: 5, max: 250 };
// Punto de partida de los botones − y + cuando todavía no hay ninguna medida.
const PESO_INICIAL = 70;
const PERIMETRO_INICIAL = 40;

export function HojaCuerpo({ fecha: pedida, onCerrar }: { fecha: string | null; onCerrar: () => void }) {
  const [fecha, setFecha] = useState(() => fechaPasada(pedida));
  // Solo lo que se tocó: lo demás sigue siendo lo guardado en esa fecha. Así, guardar una
  // corrección no borra el resto y una lectura nueva no pisa lo que se está escribiendo.
  const [escrito, setEscrito] = useState<Escrito>({});
  const [invalidos, setInvalidos] = useState<Clave[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [falla, setFalla] = useState<string | null>(null);
  const { data: registros, error, mutate } = useSWR<RegistroCorporal[]>(swrKeys.cuerpo());

  const registro = registros?.find((r) => r.fecha === fecha);
  const valor = (clave: Clave): number | null =>
    escrito[clave] !== undefined ? escrito[clave]! : registro?.[clave] ?? null;
  const notas = escrito.notas ?? registro?.notas ?? "";
  const ultimoPeso = registros?.[registros.length - 1]?.peso_kg ?? PESO_INICIAL;

  const anotar = (clave: Clave) => (v: number | null) => {
    setFalla(null);
    setInvalidos((antes) => antes.filter((c) => c !== clave));
    setEscrito((antes) => ({ ...antes, [clave]: v }));
  };
  const invalidar = (clave: Clave) => () =>
    setInvalidos((antes) => (antes.includes(clave) ? antes : [...antes, clave]));

  async function guardar(cerrar: () => void) {
    const peso_kg = valor("peso_kg");
    if (invalidos.length > 0) return setFalla("Revisá los valores marcados en rojo.");
    if (peso_kg == null) return setFalla("Cargá el peso: es lo único obligatorio.");
    setGuardando(true);
    setFalla(null);
    try {
      const guardado = await api.upsertCuerpo({
        fecha,
        peso_kg,
        brazo_cm: valor("brazo_cm"),
        pierna_cm: valor("pierna_cm"),
        abdomen_cm: valor("abdomen_cm"),
        notas: notas.trim() || null,
      });
      await mutate(
        (antes = []) =>
          [...antes.filter((r) => r.fecha !== fecha), guardado].sort((a, b) => (a.fecha < b.fecha ? -1 : 1)),
        { revalidate: false }
      );
      void mutarClave(swrKeys.stats()); // el promedio móvil lo recalcula el server
      avisar(registro ? "Registro corregido" : "Registro guardado");
      cerrar();
    } catch (e) {
      setFalla(`No se guardó: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Hoja
      titulo={registro ? "Corregir registro" : "Registro corporal"}
      onCerrar={onCerrar}
      pie={(cerrar) => (
        <>
          {falla ? (
            <p className="falla" role="alert">
              {falla}
            </p>
          ) : null}
          {/* Guardar reemplaza el registro entero: sin saber qué había, borraría lo ya cargado. */}
          <button
            type="button"
            className="boton boton--ancho"
            disabled={guardando || !registros}
            onClick={() => void guardar(cerrar)}
          >
            {guardando ? "Guardando…" : registro ? "Guardar corrección" : "Guardar registro"}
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
            setFecha(fechaPasada(e.target.value));
            setEscrito({});
            setInvalidos([]);
            setFalla(null);
          }}
        />
      </label>
      {registros ? (
        <fieldset key={fecha} className="registro" disabled={guardando}>
          <div>
            <Paso
              grande
              etiqueta="Peso, kg"
              valor={valor("peso_kg")}
              paso={0.1}
              {...PESO}
              inicial={ultimoPeso}
              placeholder={num(ultimoPeso)}
              rango={`El peso va de ${PESO.min} a ${PESO.max} kg`}
              vuelta={0}
              onCambio={anotar("peso_kg")}
              onInvalido={invalidar("peso_kg")}
            />
            <Dial
              valor={valor("peso_kg") ?? ultimoPeso}
              paso={0.1}
              cada={5}
              max={PESO.max}
              onCambio={anotar("peso_kg")}
            />
          </div>
          <h3>Perímetros, opcionales</h3>
          <ul className="registro__perimetros">
            {PERIMETROS.map(({ clave, nombre, protocolo }) => (
              <li key={clave}>
                <Paso
                  etiqueta={`${nombre}, cm`}
                  valor={valor(clave)}
                  paso={0.1}
                  {...PERIMETRO}
                  inicial={mediciones(registros, clave).pop()?.cm ?? PERIMETRO_INICIAL}
                  rango={`Va de ${PERIMETRO.min} a ${PERIMETRO.max} cm`}
                  vuelta={0}
                  onCambio={anotar(clave)}
                  onInvalido={invalidar(clave)}
                />
                <p className="tenue">{protocolo}</p>
              </li>
            ))}
          </ul>
          <label className="campo">
            <span>Notas, opcional</span>
            <textarea
              rows={2}
              value={notas}
              onChange={(e) => setEscrito((antes) => ({ ...antes, notas: e.target.value }))}
            />
          </label>
        </fieldset>
      ) : error ? (
        <div className="sin-leer" role="alert">
          <p>No se pudo leer lo cargado en esa fecha. Hace falta conexión.</p>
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
