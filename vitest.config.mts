import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // Some secrecy tests play many games, which is slow on a busy machine.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 20_000 },
});
