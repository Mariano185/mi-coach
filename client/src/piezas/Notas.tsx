// Texto del coach: párrafos, listas con "-" y **negrita**. Es markdown mínimo a propósito;
// todo lo demás se muestra tal cual lo escribió.
function conNegrita(texto: string) {
  return texto
    .split(/(\*\*.+?\*\*)/g)
    .map((parte, i) =>
      parte.startsWith("**") && parte.length > 4 ? <strong key={i}>{parte.slice(2, -2)}</strong> : parte
    );
}

const esItem = (linea: string) => linea.startsWith("-");

export function Notas({ texto }: { texto: string }) {
  // Agrupa las líneas de lista que van seguidas, para conservar el orden en que se escribió.
  const bloques: Array<string | string[]> = [];
  for (const linea of texto.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const ultimo = bloques[bloques.length - 1];
    if (!esItem(linea)) bloques.push(linea);
    else if (Array.isArray(ultimo)) ultimo.push(linea);
    else bloques.push([linea]);
  }
  return (
    <div className="notas">
      {bloques.map((b, i) =>
        Array.isArray(b) ? (
          <ul key={i}>
            {b.map((item, j) => (
              <li key={j}>{conNegrita(item.replace(/^-\s*/, ""))}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{conNegrita(b)}</p>
        )
      )}
    </div>
  );
}
