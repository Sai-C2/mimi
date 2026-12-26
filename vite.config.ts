import preact from "@preact/preset-vite";
import { defineConfig } from "vitest/config";

/** Every address is relative, so the same build works at a domain root and under /mimi/ on GitHub Pages. */
export default defineConfig({
  base: "./",
  plugins: [preact()],
  build: { target: "es2022", assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  preview: { port: 4173, strictPort: true },
  test: { include: ["tests/**/*.test.ts"] },
});
