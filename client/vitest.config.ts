import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Lo genera vite-plugin-pwa en el build; en los tests no hay service worker.
      "virtual:pwa-register": fileURLToPath(new URL("./src/test/pwa-falso.ts", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.tsx"],
    // SWR adentro del grafo de módulos de los tests: así reabrir la app también vacía su cache.
    server: { deps: { inline: ["swr"] } },
    setupFiles: ["src/test/preparar.ts"],
    // Misma zona que el server: los tests comparan horas locales.
    env: { TZ: "America/Argentina/Buenos_Aires" },
  },
});
