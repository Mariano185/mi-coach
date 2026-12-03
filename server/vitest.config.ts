import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
    singleFork: true,
    // Zona fija: los tests arman "hoy a las 18:00" con setHours() (zona del proceso) y el
    // server calcula la hora en ZONA_HORARIA (reloj.ts). Así coinciden en cualquier máquina.
    env: { TZ: "America/Argentina/Buenos_Aires" },
  },
});
