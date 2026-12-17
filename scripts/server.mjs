// The Workmap runtime behind `npx workmap <folder>`: serves the built app and
// the local file API for one Workmap folder, and tells open pages to
// reload when a file in the folder changes. No backend, accounts or keys.
//
// WORKMAP_FOLDER must be set before this module loads: the registry reads it.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync, watch } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { companyRoot, companyRoots, listCompanies } from "./companies.mjs";
import { revealMiddleware } from "./step-files.mjs";
import { workspaceHomeMiddleware } from "./workspace-home.mjs";
import { describeStepMiddleware } from "./describe-step.mjs";
import { cloudShareMiddleware } from "./cloud-share.mjs";
import { readBrain } from "./compile-brain.mjs";
import { brainMiddleware, isRecentSourceSave } from "./write-brain.mjs";
import { mapperMiddleware } from "./mapper-local.mjs";
import { companyIdentityMiddleware } from "./company-identity.mjs";
import { onboardingProfileMiddleware } from "./onboarding-profile.mjs";
import { toolLogoMiddleware } from "./tool-logo.mjs";
import { inStateFolder } from "./workspace-layout.mjs";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

// Built files only, never a path outside the app folder.
export function staticFile(app, url) {
  const path = decodeURIComponent(new URL(url, "http://localhost").pathname);
  const file = resolve(app, "." + (path === "/" ? "/index.html" : path));
  if (!file.startsWith(resolve(app) + sep)) return null;
  return existsSync(file) && statSync(file).isFile() ? file : null;
}

// Which changes should refresh the map: source Markdown and JSON, not
// Workmap's own derived files and not a save the page itself just made.
export function isSourceChange(root, file) {
  const relative = file.slice(root.length).replaceAll("\\", "/");
  return (
    /\.(md|json)$/.test(file) &&
    !/(^|\/)(\.git|node_modules)\//.test(relative) &&
    !inStateFolder(relative, "generated") &&
    !inStateFolder(relative, "mapper") &&
    // Onboarding's progress (profile.json) is saved on every answer and read
    // by the page itself: reloading for it would loop.
    !inStateFolder(relative, "onboarding") &&
    // A Workmap's published links aren't part of the map.
    !inStateFolder(relative, "share") &&
    !isRecentSourceSave(file)
  );
}

export function startServer({ port = 4747, host = "127.0.0.1", app } = {}) {
  const dist = app ?? fileURLToPath(new URL("../dist/", import.meta.url));
  if (!existsSync(join(dist, "index.html")))
    throw new Error(
      `The Workmap app isn't built (${dist}). Run npm run build first.`,
    );
  const [root] = Object.values(companyRoots);
  const clients = new Set();
  const broadcast = (event, data = {}) => {
    for (const res of clients)
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const middleware = [
    toolLogoMiddleware,
    mapperMiddleware,
    companyIdentityMiddleware,
    onboardingProfileMiddleware,
    brainMiddleware,
    revealMiddleware(companyRoot),
    workspaceHomeMiddleware(companyRoot),
    describeStepMiddleware(),
    cloudShareMiddleware(companyRoot),
  ];
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    if (path === "/api/events") {
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-store",
        connection: "keep-alive",
      });
      res.write("retry: 1000\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    let i = 0;
    const next = () => {
      const handler = middleware[i++];
      if (handler) return void handler(req, res, next);
      if (!["GET", "HEAD"].includes(req.method ?? "")) {
        res.statusCode = 405;
        return res.end();
      }
      const file = staticFile(dist, req.url ?? "/");
      if (!file) {
        res.statusCode = 404;
        return res.end("Not found");
      }
      res.setHeader(
        "content-type",
        types[extname(file)] ?? "application/octet-stream",
      );
      res.setHeader("x-content-type-options", "nosniff");
      // The page is fetched fresh each time, so after an update it never
      // points at scripts a new build has replaced; those are named by
      // their content and never change.
      res.setHeader(
        "cache-control",
        file.includes(`${sep}assets${sep}`) ? "public, max-age=31536000, immutable" : "no-cache",
      );
      res.end(req.method === "HEAD" ? undefined : readFileSync(file));
    };
    next();
  });

  let timer;
  const watcher = watch(root, { recursive: true }, (_event, name) => {
    if (!name || !isSourceChange(root, join(root, name))) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        readBrain(root);
        broadcast("reload");
      } catch (error) {
        broadcast("problem", { message: error.message });
      }
    }, 250);
  });

  return new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(port, host, () => {
      server.off("error", fail);
      const { port: actual } = server.address();
      done({
        url: `http://${host}:${actual}/`,
        root,
        name: listCompanies()[0]?.name,
        close: () => {
          watcher.close();
          clearTimeout(timer);
          for (const res of clients) res.end();
          return new Promise((closed) => server.close(closed));
        },
      });
    });
  });
}
