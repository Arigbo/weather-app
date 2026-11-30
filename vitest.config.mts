import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Pin the process timezone so wall-clock formatting is checked against a
    // zone that differs from every fixture location.
    env: { TZ: "America/Los_Angeles" },
  },
});
