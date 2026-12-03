import { describe, expect, it } from "vitest";
import { ahoraLocal, ZONA_HORARIA } from "../reloj.js";

// Instantes absolutos (Z = UTC): el resultado no depende de la zona de la máquina que corre
// los tests, porque reloj.ts formatea con timeZone explícito.
describe("ahoraLocal (zona del atleta, no la del host)", () => {
  it("usa la zona de Argentina", () => {
    expect(ZONA_HORARIA).toBe("America/Argentina/Buenos_Aires");
  });

  it("convierte la hora UTC a UTC−3 (el bug: hora_fin salía 3 h adelantada)", () => {
    expect(ahoraLocal(new Date("2026-12-03T21:30:15Z"))).toEqual({ fecha: "2026-12-03", hora: "18:30:15" });
  });

  it("una sesión nocturna queda en el día local, aunque en UTC ya sea mañana", () => {
    expect(ahoraLocal(new Date("2026-12-04T01:05:00Z"))).toEqual({ fecha: "2026-12-03", hora: "22:05:00" });
  });

  it("medianoche local sale 00, no 24", () => {
    expect(ahoraLocal(new Date("2026-12-04T03:00:00Z"))).toEqual({ fecha: "2026-12-04", hora: "00:00:00" });
  });
});
