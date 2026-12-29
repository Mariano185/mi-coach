import { useEffect, useId, useRef, useState, type CSSProperties, type Ref } from "react";
import { acotar, leerNumero, num, redondear } from "../numero";
import { Icono } from "./Icono";

const ESPERA_REPETIR_MS = 420;

export interface PasoProps {
  etiqueta: string;
  valor: number | null;
  paso: number;
  min: number;
  max: number;
  entero?: boolean;
  /** Lo que pone el primer toque de − o + si el campo está vacío. */
  inicial: number | null;
  /** Se ve en gris con el campo vacío. */
  placeholder?: string;
  /** Qué decir si lo escrito no vale. */
  rango: string;
  /** `toque`: vino de los botones − y +, no de escribir. */
  onCambio: (v: number | null, toque: boolean) => void;
  /** Lo escrito dejó de valer: no hay que guardarlo. */
  onInvalido: () => void;
  onEnter?: () => void;
  refInput?: Ref<HTMLInputElement>;
  pie?: string;
  grande?: boolean;
  /** Cuando cambia, el campo deja lo que se estaba escribiendo y muestra el valor. */
  vuelta: number;
}

// Un número que se escribe o se ajusta con − y + (mantener apretado repite).
export function Paso(p: PasoProps) {
  // Mientras se escribe manda el texto: "8," y "08" todavía no son el número final.
  const [texto, setTexto] = useState<string | null>(null);
  const [mal, setMal] = useState(false);
  const [vuelta, setVuelta] = useState(p.vuelta);
  if (vuelta !== p.vuelta) {
    setVuelta(p.vuelta);
    setTexto(null);
    setMal(false);
  }
  const actual = useRef(p);
  actual.current = p;
  const idError = useId();

  function sumar(signo: 1 | -1) {
    const { valor, inicial, paso, min, max, onCambio } = actual.current;
    setTexto(null);
    setMal(false);
    if (valor == null) onCambio(acotar(inicial ?? (signo > 0 ? min + (min === 0 ? paso : 0) : min), min, max), true);
    else onCambio(acotar(redondear(valor + signo * paso), min, max), true);
  }

  function escribir(t: string) {
    setTexto(t);
    const v = leerNumero(t);
    const vale =
      v === null || (v !== undefined && v >= p.min && v <= p.max && (!p.entero || Number.isInteger(v)));
    setMal(!vale);
    if (vale) p.onCambio(v, false);
    else p.onInvalido();
  }

  const boton = (signo: 1 | -1) => (
    <BotonRepetir
      nombre={`${signo > 0 ? "Subir" : "Bajar"} ${p.etiqueta.toLowerCase()}`}
      icono={signo > 0 ? "mas" : "menos"}
      alTocar={() => sumar(signo)}
    />
  );

  const visible = texto ?? (p.valor == null ? "" : num(p.valor));
  return (
    <div
      className={`paso${p.grande ? " paso--grande" : ""}${p.valor == null ? " paso--vacio" : ""}${mal ? " paso--mal" : ""}`}
    >
      {boton(-1)}
      <label className="paso__medio">
        <span className="paso__etiqueta">{p.etiqueta}</span>
        <input
          ref={p.refInput}
          inputMode={p.entero ? "numeric" : "decimal"}
          enterKeyHint={p.onEnter ? "next" : "done"}
          autoComplete="off"
          style={{ "--cifras": visible.length } as CSSProperties}
          placeholder={p.placeholder ?? "—"}
          value={visible}
          aria-invalid={mal}
          aria-describedby={mal ? idError : undefined}
          onFocus={(e) => {
            // Seleccionado: escribir reemplaza, sin tener que borrar antes. Se repite un cuadro
            // después porque al tocar, Safari pone el cursor recién ahí; pero solo si nadie
            // escribió ni se fue: select() también devuelve el foco.
            const el = e.currentTarget;
            const antes = el.value;
            el.select();
            requestAnimationFrame(() => {
              if (document.activeElement === el && el.value === antes) el.select();
            });
          }}
          onChange={(e) => escribir(e.target.value)}
          onBlur={() => {
            if (!mal) setTexto(null); // lo que no vale queda a la vista, con su aviso
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (p.onEnter) p.onEnter();
            else e.currentTarget.blur();
          }}
        />
      </label>
      {boton(1)}
      {mal ? (
        <span className="paso__pie mal" id={idError} role="alert">
          {p.rango}. No se guarda.
        </span>
      ) : p.pie ? (
        <span className="paso__pie">{p.pie}</span>
      ) : null}
    </div>
  );
}

function BotonRepetir({
  nombre,
  icono,
  alTocar,
}: {
  nombre: string;
  icono: "mas" | "menos";
  alTocar: () => void;
}) {
  const reloj = useRef<ReturnType<typeof setTimeout>>();
  const repitio = useRef(false);
  const tocar = useRef(alTocar);
  tocar.current = alTocar;
  const soltar = () => clearTimeout(reloj.current);
  useEffect(() => soltar, []);

  function apretar() {
    repitio.current = false;
    let ms = 340;
    const repetir = () => {
      repitio.current = true;
      tocar.current();
      ms = Math.max(60, ms * 0.8);
      reloj.current = setTimeout(repetir, ms);
    };
    reloj.current = setTimeout(repetir, ESPERA_REPETIR_MS);
  }

  return (
    <button
      type="button"
      className="redondo"
      aria-label={nombre}
      onPointerDown={apretar}
      onPointerUp={soltar}
      onPointerLeave={soltar}
      onPointerCancel={soltar}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        // Al soltar después de repetir también llega un clic: ese no suma.
        if (!repitio.current) alTocar();
        repitio.current = false;
      }}
    >
      <Icono n={icono} />
    </button>
  );
}
