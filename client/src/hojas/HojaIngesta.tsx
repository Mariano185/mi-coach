import { useId, useRef, useState } from "react";
import useSWR, { mutate as mutarClave } from "swr";
import { api } from "../api";
import { fechaLarga, fechaPasada } from "../fecha";
import { cierranConLasKcal, kcalDeMacros, MACROS } from "../macros";
import { leerNumero, num } from "../numero";
import { avisar } from "../piezas/avisar";
import { swrKeys } from "../swr";
import type { NutricionDia, UpsertIngestaDiariaInput } from "../types";
import { Hoja } from "./Hoja";

const CAMPOS = [
  { clave: "kcal", nombre: "Kcal", unidad: "kcal" },
  ...MACROS.map(({ clave, nombre }) => ({ clave, nombre, unidad: "g" }) as const),
] as const;
type Clave = (typeof CAMPOS)[number]["clave"];
type Escrito = Partial<Record<Clave | "comentario", string>>;

const leerEntero = (texto: string): number | null => {
  const n = leerNumero(texto);
  return n != null && Number.isInteger(n) && n >= 0 ? n : null;
};

export function HojaIngesta({ fecha: pedida, onCerrar }: { fecha: string | null; onCerrar: () => void }) {
  const fecha = fechaPasada(pedida);
  // keepPreviousData: false (pisa el global): nunca precargar lo de otra fecha.
  const { data, error, mutate } = useSWR<NutricionDia>(swrKeys.nutricionDia(fecha), {
    keepPreviousData: false,
  });
  // Solo lo que se tocó: lo demás sigue siendo lo guardado en esa fecha.
  const [escrito, setEscrito] = useState<Escrito>({});
  const [revisado, setRevisado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [falla, setFalla] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();

  const ingesta = data?.ingesta;
  const texto = (clave: Clave) => escrito[clave] ?? (ingesta ? String(ingesta[clave]) : "");
  const comentario = escrito.comentario ?? ingesta?.comentario ?? "";
  const valores = Object.fromEntries(CAMPOS.map(({ clave }) => [clave, leerEntero(texto(clave))])) as Record<
    Clave,
    number | null
  >;
  const deMacros = MACROS.every(({ clave }) => valores[clave] != null)
    ? kcalDeMacros(valores as Record<Clave, number>)
    : null;

  async function guardar(cerrar: () => void) {
    setRevisado(true);
    const malo = CAMPOS.find(({ clave }) => valores[clave] == null);
    if (malo) {
      form.current?.querySelector<HTMLInputElement>(`[name="${malo.clave}"]`)?.focus();
      return;
    }
    setGuardando(true);
    setFalla(null);
    try {
      const input: UpsertIngestaDiariaInput = {
        fecha,
        ...(valores as Record<Clave, number>),
        comentario: comentario.trim() || null,
      };
      const guardada = await api.upsertIngesta(input);
      await mutate((antes) => antes && { ...antes, ingesta: guardada }, { revalidate: false });
      void mutarClave((clave) => typeof clave === "string" && clave.startsWith("/api/nutricion/rango"));
      avisar(ingesta ? "Ingesta corregida" : "Ingesta guardada");
      cerrar();
    } catch (e) {
      setFalla(`No se guardó: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Hoja
      titulo={ingesta ? "Corregir ingesta" : "Cargar ingesta"}
      onCerrar={onCerrar}
      pie={
        <>
          {falla ? (
            <p className="falla" role="alert">
              {falla}
            </p>
          ) : null}
          <button type="submit" form={id} className="boton boton--ancho" disabled={guardando || !data}>
            {guardando ? "Guardando…" : ingesta ? "Guardar corrección" : "Guardar ingesta"}
          </button>
        </>
      }
    >
      {(cerrar) =>
        data ? (
          <form
            id={id}
            ref={form}
            className="ingesta"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!guardando) void guardar(cerrar);
            }}
          >
            <p className="tenue">
              {fechaLarga(fecha)}. Copiá los totales del resumen diario de MyFitnessPal: los cuatro
              valores son obligatorios.
            </p>
            <div className="ingesta__valores">
              {CAMPOS.map(({ clave, nombre, unidad }) => {
                const mal = revisado && valores[clave] == null;
                return (
                  <label key={clave} className={mal ? "campo campo--mal" : "campo"}>
                    <span id={`${id}-${clave}-n`}>{unidad === "g" ? `${nombre}, g` : nombre}</span>
                    <input
                      name={clave}
                      inputMode="numeric"
                      autoComplete="off"
                      value={texto(clave)}
                      disabled={guardando}
                      aria-labelledby={`${id}-${clave}-n`}
                      aria-invalid={mal}
                      aria-describedby={mal ? `${id}-${clave}` : undefined}
                      onChange={(e) => setEscrito({ ...escrito, [clave]: e.target.value })}
                    />
                    {mal ? <small id={`${id}-${clave}`}>Un entero, 0 o más</small> : null}
                  </label>
                );
              })}
            </div>
            <p className="ingesta__cuenta" role="status">
              {deMacros == null || valores.kcal == null ? null : cierranConLasKcal(deMacros, valores.kcal) ? (
                `Los macros suman ${num(deMacros)} kcal: cierran.`
              ) : (
                <b>
                  Los macros suman {num(deMacros)} kcal y pusiste {num(valores.kcal)}. Fijate si hay un error
                  de tipeo; igual lo podés guardar.
                </b>
              )}
            </p>
            <label className="campo">
              <span>Comentario, opcional</span>
              <textarea
                rows={2}
                placeholder="Ej: la cena fue a ojo"
                value={comentario}
                disabled={guardando}
                onChange={(e) => setEscrito({ ...escrito, comentario: e.target.value })}
              />
            </label>
          </form>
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
        )
      }
    </Hoja>
  );
}
