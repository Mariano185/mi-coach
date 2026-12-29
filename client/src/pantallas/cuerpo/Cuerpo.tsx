import { useState } from "react";
import useSWR from "swr";
import { fechaCorta, hace, hoyLocal, sumarDias } from "../../fecha";
import { useHoja } from "../../hojas/useHoja";
import { num, redondear } from "../../numero";
import { mediciones, PERIMETROS } from "../../perimetros";
import { Cinta } from "../../piezas/Cinta";
import { Icono } from "../../piezas/Icono";
import { Linea } from "../../piezas/Linea";
import { swrKeys } from "../../swr";
import type { RegistroCorporal, Stats, WeightTrendPoint } from "../../types";

const EN_LA_LISTA = 8;

const conSigno = (n: number) => `${n > 0 ? "+" : "−"}${num(Math.abs(n))}`;

export function Cuerpo() {
  const { abrir } = useHoja();
  const { data: registros, error, mutate } = useSWR<RegistroCorporal[]>(swrKeys.cuerpo());
  // El promedio móvil lo calcula el server.
  const { data: stats } = useSWR<Stats>(swrKeys.stats());
  const ultimo = registros?.[registros.length - 1];

  return (
    <div className="pagina">
      <header className="cabecera">
        <div>
          <h1>Cuerpo</h1>
          <p>
            {ultimo ? `Último registro ${hace(ultimo.fecha)}` : registros ? "Todavía no hay registros" : null}
          </p>
        </div>
        <button type="button" className="boton" onClick={() => abrir("cuerpo", hoyLocal())}>
          Registrar
        </button>
      </header>
      {registros ? (
        <>
          <div className="cuerpo">
            <Peso ultimo={ultimo} tendencia={stats?.tendencia_peso} />
            <Perimetros registros={registros} />
          </div>
          {registros.length > 0 ? <Registros registros={registros} /> : null}
        </>
      ) : error ? (
        <div className="cuerpo__falla" role="alert">
          <p>No se pudieron cargar tus registros. Hace falta conexión para verlos por primera vez.</p>
          <button type="button" className="boton" onClick={() => void mutate()}>
            Reintentar
          </button>
        </div>
      ) : (
        <p className="tenue" role="status">
          Cargando…
        </p>
      )}
    </div>
  );
}

function Peso({
  ultimo,
  tendencia,
}: {
  ultimo: RegistroCorporal | undefined;
  tendencia: WeightTrendPoint[] | undefined;
}) {
  const [dias, setDias] = useState(90);
  if (!ultimo) {
    return (
      <section aria-label="Peso">
        <p className="cuerpo__kg cuerpo__kg--falta">Sin peso cargado</p>
        <p className="cuerpo__lectura">
          Tocá Registrar para cargar el primero. Con más de uno vas a ver la tendencia acá.
        </p>
      </section>
    );
  }
  const desde = sumarDias(hoyLocal(), -dias);
  const puntos = (tendencia ?? [])
    .filter((p) => p.fecha >= desde)
    .map((p) => ({ fecha: p.fecha, y: p.promedio_movil_7d, peso: p.peso_kg }));
  const promedio = tendencia?.[tendencia.length - 1]?.promedio_movil_7d;
  const cambio = puntos.length > 1 ? redondear(puntos[puntos.length - 1].y - puntos[0].y) : null;
  return (
    <section aria-label="Peso">
      <p className="cuerpo__kg">
        {num(ultimo.peso_kg)} <small>kg</small>
      </p>
      {promedio != null ? (
        <p className="cuerpo__lectura">
          Promedio de 7 registros: <b>{num(promedio, 1)} kg</b>
          {cambio != null
            ? `, ${Math.abs(cambio) < 0.05 ? "igual que" : `${conSigno(Math.round(cambio * 10) / 10)} desde`} el ${fechaCorta(puntos[0].fecha)}`
            : ""}
          .
        </p>
      ) : null}
      <div className="segmento" role="group" aria-label="Período">
        {[30, 60, 90].map((n) => (
          <button key={n} type="button" aria-pressed={dias === n} onClick={() => setDias(n)}>
            {n} días
          </button>
        ))}
      </div>
      {puntos.length > 0 ? (
        <div className="bloque">
          <Linea
            key={dias}
            puntos={puntos}
            color="var(--accion)"
            etiqueta="Peso por fecha"
            crudo={(p) => p.peso}
            detalle={(p) => (
              <>
                <b>{num(p.peso)} kg</b>
                <span>promedio {num(p.y, 1)}</span>
                <span>{fechaCorta(p.fecha)}</span>
              </>
            )}
            enPalabras={(p) => `${fechaCorta(p.fecha)}: ${num(p.peso)} kg, promedio ${num(p.y, 1)}`}
          />
          <p className="leyenda">
            <span>
              <i className="cuerpo__trazo" />
              Promedio de 7 registros
            </span>
            <span>
              <i className="cuerpo__punto" />
              Peso del día
            </span>
          </p>
        </div>
      ) : tendencia ? (
        <p className="bloque tenue">No hay registros en los últimos {dias} días.</p>
      ) : null}
    </section>
  );
}

function Perimetros({ registros }: { registros: RegistroCorporal[] }) {
  return (
    <section className="perimetros">
      <h2>Perímetros</h2>
      <ul>
        {PERIMETROS.map(({ clave, nombre, protocolo }) => {
          const [anterior, ultima] = [undefined, undefined, ...mediciones(registros, clave)].slice(-2);
          const cambio = ultima && anterior ? redondear(ultima.cm - anterior.cm) : null;
          return (
            <li key={clave}>
              <p className="perimetros__medida">
                <span>{nombre}</span>
                {ultima ? (
                  <b>
                    {num(ultima.cm)} <small>cm</small>
                  </b>
                ) : null}
                <em>
                  {!ultima
                    ? "Sin medir"
                    : `${fechaCorta(ultima.fecha)}, ${
                        cambio == null
                          ? "primera medición"
                          : cambio === 0
                            ? "sin cambio"
                            : `${conSigno(cambio)} cm`
                      }`}
                </em>
              </p>
              {ultima ? <Cinta key={ultima.cm} cm={ultima.cm} anterior={anterior?.cm ?? null} /> : null}
              <p className="tenue">{protocolo}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Registros({ registros }: { registros: RegistroCorporal[] }) {
  const { abrir } = useHoja();
  const ultimos = registros.slice(-EN_LA_LISTA).reverse();
  return (
    <section className="registros">
      <h2>Últimos registros</h2>
      <ul className="filas">
        {ultimos.map((r) => {
          const medidas = PERIMETROS.filter(({ clave }) => r[clave] != null).map(
            ({ clave, nombre }) => `${nombre.toLowerCase()} ${num(r[clave])}`
          );
          return (
            <li key={r.fecha}>
              <button type="button" aria-haspopup="dialog" onClick={() => abrir("cuerpo", r.fecha)}>
                <span className="solo-lector">Corregir</span>
                <span className="registros__fecha">{fechaCorta(r.fecha)}</span>
                <b>{num(r.peso_kg)} kg</b>
                <span className="registros__mas">
                  {[medidas.join(", "), r.notas].filter(Boolean).join(". ")}
                </span>
                <Icono n="lapiz" t={18} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="tenue">Para corregir uno anterior, tocá Registrar y elegí su fecha.</p>
    </section>
  );
}
