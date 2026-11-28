import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Configuração só do `npm run test:reais`. Separada da principal para que o
// `npm test` e o CI, que não têm os documentos reais, não dependam deles.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["testes-reais/**/*.reais.test.ts"],
    testTimeout: 60_000,
  },
});
