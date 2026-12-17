import { dirname, resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { compileBrain } from "./scripts/compile-brain.mjs";
import { companyRoots } from "./scripts/companies.mjs";
import { mapperMiddleware } from "./scripts/mapper-local.mjs";
import { companyIdentityMiddleware } from "./scripts/company-identity.mjs";
import { onboardingProfileMiddleware } from "./scripts/onboarding-profile.mjs";
import { brainMiddleware, isRecentSourceSave } from "./scripts/write-brain.mjs";
import { toolLogoMiddleware } from "./scripts/tool-logo.mjs";
import { revealMiddleware } from "./scripts/step-files.mjs";
import { workspaceHomeMiddleware } from "./scripts/workspace-home.mjs";
import { describeStepMiddleware } from "./scripts/describe-step.mjs";
import { cloudShareMiddleware } from "./scripts/cloud-share.mjs";
import { companyRoot } from "./scripts/companies.mjs";
import { inStateFolder, statePath } from "./scripts/workspace-layout.mjs";

// Paid features plug in through one module. The free build uses
// src/extensions/none.ts; a paid build sets WORKMAP_EXTENSIONS to another
// module (relative to this folder) that exports the same `extensions` object.
const extensions = process.env.WORKMAP_EXTENSIONS
  ? resolve(import.meta.dirname, process.env.WORKMAP_EXTENSIONS)
  : resolve(import.meta.dirname, "src/extensions/none.ts");

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "company-brain-markdown",
      buildStart() {
        compileBrain();
      },
      handleHotUpdate({ file }) {
        // Source changes trigger one explicit reload after validation. Do not
        // interrupt an editor's save response with a generated JSON HMR event.
        if (file.endsWith("/src/generated/brain.json")) return [];
      },
      configureServer(server) {
        server.middlewares.use(toolLogoMiddleware);
        server.middlewares.use(mapperMiddleware);
        server.middlewares.use(companyIdentityMiddleware);
        server.middlewares.use(onboardingProfileMiddleware);
        server.middlewares.use(brainMiddleware);
        server.middlewares.use(revealMiddleware(companyRoot));
        server.middlewares.use(workspaceHomeMiddleware(companyRoot));
        server.middlewares.use(describeStepMiddleware());
        server.middlewares.use(cloudShareMiddleware(companyRoot));
        const roots = Object.values(companyRoots);
        server.watcher.add(roots);
        let refreshTimer: ReturnType<typeof setTimeout>;
        server.watcher.on("all", (event, path) => {
          // A registered client may live inside another company's folder.
          // Rebuild only the most specific owner.
          const ownerRoot = roots
            .filter((root) => path.startsWith(root))
            .sort((a, b) => b.length - a.length)[0];
          if (
            !["add", "change", "unlink"].includes(event) ||
            isRecentSourceSave(path) ||
            !roots.some((root) => path.startsWith(root)) ||
            inStateFolder(path, "generated") ||
            inStateFolder(path, "mapper") ||
            // Onboarding saves its progress here as people answer; the page
            // reads it itself, so a reload would only restart the screen.
            inStateFolder(path, "onboarding") ||
            // A Workmap's published links aren't part of the map.
            inStateFolder(path, "share") ||
            !/\.(md|json)$/.test(path)
          )
            return;
          clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            try {
              // Only the company that owns the changed file; other registered
              // workspaces may not be checked out on this machine.
              for (const root of Object.values(companyRoots)) {
                if (root !== ownerRoot) continue;
                compileBrain(
                  root,
                  resolve(root, statePath("generated/brain.json")),
                );
              }
              server.ws.send({ type: "full-reload" });
            } catch (error) {
              const message =
                error instanceof Error ? error.message : String(error);
              server.config.logger.error(message);
              server.ws.send({
                type: "error",
                err: { message, stack: "", plugin: "company-brain-markdown" },
              });
            }
          }, 250);
        });
      },
    },
  ],
  server: {
    fs: {
      // A paid build's extensions live outside this folder.
      allow: [import.meta.dirname, dirname(extensions)],
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
      ],
    },
  },
  build: {
    rollupOptions: {
      input: {
        station: resolve(import.meta.dirname, "index.html"),
      },
    },
  },
  resolve: {
    alias: {
      "@workmap/extensions": extensions,
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
});
