// Las tres luces de los jueces. Decorativas: lo que quieren decir está escrito al lado.
export function Focos({ prendidos = 3 }: { prendidos?: number }) {
  return (
    <div className="focos" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <i key={i} className={i < prendidos ? "prendido" : undefined} />
      ))}
    </div>
  );
}
