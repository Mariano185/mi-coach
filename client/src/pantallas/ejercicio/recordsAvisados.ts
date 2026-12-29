// De qué series ya se festejó el Récord. Queda en el teléfono: corregirlas otro día tampoco lo
// repite.
const CLAVE = "mi-coach:records-avisados";
const MAXIMO = 100;

function leer(): number[] {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? "[]") as number[];
  } catch {
    return [];
  }
}

export const recordYaAvisado = (setId: number): boolean => leer().includes(setId);

export function anotarRecordAvisado(setId: number): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify([...leer(), setId].slice(-MAXIMO)));
  } catch {
    // Sin almacenamiento, lo peor que pasa es que se repita.
  }
}
