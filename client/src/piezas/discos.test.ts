import { expect, it } from "vitest";
import { discosPorLado } from "./discos";

it.each([
  [20, []],
  [25, [2.5]],
  [100, [20, 20]],
  [145, [20, 20, 20, 2.5]],
  [175, [20, 20, 20, 15, 2.5]],
])("%s kg se arma con %j por lado", (total, lado) => {
  expect(discosPorLado(total, 20)).toEqual(lado);
});

it.each([15, 22.5, 92.5, 101])("%s kg no se arma con los discos que hay", (total) => {
  expect(discosPorLado(total, 20)).toBeNull();
});
