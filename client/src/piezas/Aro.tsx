/** Avance en forma de aro, como un disco visto de frente. Decorativo: el número va escrito cerca. */
export function Aro({
  avance,
  tam = 58,
  grosor = 6,
  color = "var(--accion)",
  children,
}: {
  avance: number; // de 0 a 1
  tam?: number;
  grosor?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  const r = (tam - grosor) / 2;
  const largo = 2 * Math.PI * r;
  const hecho = Math.min(1, avance);
  const circulo = { cx: tam / 2, cy: tam / 2, r, fill: "none", strokeWidth: grosor };
  return (
    <span className="aro" style={{ width: tam, height: tam }}>
      <svg width={tam} height={tam} aria-hidden="true">
        <circle {...circulo} stroke="var(--sup3)" />
        {hecho > 0 ? (
          <circle
            {...circulo}
            className="aro__arco"
            stroke={color}
            strokeLinecap={hecho === 1 ? "butt" : "round"}
            strokeDasharray={largo}
            strokeDashoffset={largo * (1 - hecho)}
            style={{ "--largo": largo } as React.CSSProperties}
            transform={`rotate(-90 ${tam / 2} ${tam / 2})`}
          />
        ) : null}
      </svg>
      <span>{children}</span>
    </span>
  );
}
