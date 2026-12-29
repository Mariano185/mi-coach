// Avance de un ejercicio, una luz por serie.
export function Luces({ total, hechas }: { total: number; hechas: number }) {
  return (
    <span className="luces" role="img" aria-label={`${hechas} de ${total} series hechas`}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < hechas ? "prendida" : undefined} />
      ))}
    </span>
  );
}
