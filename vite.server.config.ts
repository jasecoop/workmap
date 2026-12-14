// Bundles the runtime behind `npx workmap` into dist-server/. Node won't strip
// TypeScript types inside node_modules, so the published package must not
// import .ts files at run time; dependencies stay external.
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  build: {
    ssr: true,
    outDir: "dist-server",
    emptyOutDir: true,
    target: "node22",
    rollupOptions: {
      input: {
        server: resolve(import.meta.dirname, "scripts/server.mjs"),
        "compile-brain": resolve(import.meta.dirname, "scripts/compile-brain.mjs"),
        "workspace-home": resolve(import.meta.dirname, "scripts/workspace-home.mjs"),
      },
      output: { entryFileNames: "[name].js", format: "es" },
    },
  },
});
