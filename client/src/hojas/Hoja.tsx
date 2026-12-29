import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import { Icono } from "../piezas/Icono";
import { reducido } from "../marco/transicion";

const MS_SALIDA = 220; // igual que la transición de .hoja en estilos/piezas.css
const ARRASTRE_PARA_CERRAR = 90;

type Contenido = React.ReactNode | ((cerrar: () => void) => React.ReactNode);

interface Props {
  titulo: string;
  onCerrar: () => void;
  children: Contenido;
  pie?: Contenido;
}

// Hoja sobre la pantalla actual. Es un <dialog> modal: el navegador deja inerte lo de atrás,
// así el foco no se escapa. Se cierra con Escape, tocando afuera, con la cruz o arrastrándola
// hacia abajo, y devuelve el foco adonde estaba.
// `children` y `pie` pueden ser una función que recibe cómo cerrarla con su animación.
export function Hoja({ titulo, onCerrar, children, pie }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const arrastre = useRef<number | null>(null);
  const cerrando = useRef(false);
  const [sale, setSale] = useState(false);
  const idTitulo = useId();

  const cerrar = useCallback(() => {
    if (cerrando.current) return;
    cerrando.current = true;
    setSale(true);
    setTimeout(onCerrar, reducido() ? 0 : MS_SALIDA);
  }, [onCerrar]);

  useLayoutEffect(() => {
    const hoja = ref.current;
    if (!hoja) return;
    const antes = document.activeElement;
    if (!hoja.open) hoja.showModal();
    // Foco en la hoja y no en su primer campo: en el teléfono abriría el teclado.
    hoja.focus({ preventScroll: true });
    return () => {
      hoja.close();
      if (antes instanceof HTMLElement) antes.focus({ preventScroll: true });
    };
  }, []);

  function mover(y: number) {
    if (arrastre.current == null || !ref.current) return;
    ref.current.style.translate = `0 ${Math.max(0, y - arrastre.current)}px`;
  }
  function soltar(y: number) {
    if (arrastre.current == null || !ref.current) return;
    const bajo = y - arrastre.current;
    arrastre.current = null;
    if (bajo > ARRASTRE_PARA_CERRAR) cerrar();
    else ref.current.style.translate = "";
  }

  const armar = (c: Contenido) => (typeof c === "function" ? c(cerrar) : c);

  return (
    <dialog
      ref={ref}
      className={`hoja${sale ? " hoja--sale" : ""}`}
      aria-labelledby={idTitulo}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
      onClose={cerrar}
      onClick={(e) => {
        // El clic en el fondo llega al <dialog>, pero fuera de su recuadro.
        if (e.target !== ref.current) return;
        const r = ref.current.getBoundingClientRect();
        const adentro =
          e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (!adentro) cerrar();
      }}
    >
      <header
        className="hoja__cabecera"
        onPointerDown={(e) => {
          if (e.pointerType !== "touch" || (e.target as Element).closest("button")) return;
          arrastre.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => mover(e.clientY)}
        onPointerUp={(e) => soltar(e.clientY)}
        onPointerCancel={() => soltar(arrastre.current ?? 0)}
      >
        <h2 id={idTitulo}>{titulo}</h2>
        <button type="button" className="redondo" aria-label="Cerrar" onClick={cerrar}>
          <Icono n="cerrar" t={18} />
        </button>
      </header>
      <div className="hoja__cuerpo">{armar(children)}</div>
      {pie ? <footer className="hoja__pie">{armar(pie)}</footer> : null}
    </dialog>
  );
}
