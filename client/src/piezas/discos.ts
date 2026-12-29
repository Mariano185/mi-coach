import { num } from "../numero";

/** Los discos que hay, de mayor a menor. */
const DISCOS = [20, 15, 10, 5, 2.5] as const;
export type Disco = (typeof DISCOS)[number];

/** Qué discos van de cada lado, de adentro hacia afuera. `null` si el peso no se arma con ellos. */
export function discosPorLado(total: number, barra: number): Disco[] | null {
  let resto = (total - barra) / 2;
  if (resto < 0) return null;
  const lado: Disco[] = [];
  for (const d of DISCOS) {
    for (; resto >= d; resto -= d) lado.push(d);
  }
  return resto === 0 ? lado : null;
}

export const textoDiscos = (lado: Disco[], barra: number): string =>
  lado.length === 0
    ? `Barra sola, ${num(barra)} kg`
    : `${lado.map((d) => num(d)).join(" + ")} por lado`;
