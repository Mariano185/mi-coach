/** Tipo de día que puso el coach. En los programas viejos era solo A o B. */
export function Tipo({ tipo }: { tipo: string | null }) {
  if (!tipo) return null;
  return <span className="tipo">{tipo === "A" || tipo === "B" ? `Opción ${tipo}` : tipo}</span>;
}
