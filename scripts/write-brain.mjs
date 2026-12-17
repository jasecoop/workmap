import { readFileSync } from "node:fs";
import { join } from "node:path";
import { moveWorkmap } from "./move-workmap.mjs";
import { compileBrain, readBrain, sourceRoot } from "./compile-brain.mjs";
import { companyRoot, listCompanies } from "./companies.mjs";
import { saveDefinition as saveStored } from "./save-definition.mjs";
import { statePath } from "./workspace-layout.mjs";
import { storeOf } from "./workspace-store.mjs";
// Saves from the app update the open page in place. The file watcher skips
// its full-page reload for a file a save just wrote, while unchanged.
const recentSourceWrites = new Map();
export function isRecentSourceSave(path) {
  const saved = recentSourceWrites.get(path);
  if (!saved) return false;
  if (saved.until < Date.now()) {
    recentSourceWrites.delete(path);
    return false;
  }
  try {
    return readFileSync(path, "utf8") === saved.raw;
  } catch {
    return false;
  }
}
export function saveDefinition(request, root = sourceRoot) {
  const store = storeOf(root);
  return saveStored(request, store, {
    // The page that saved already shows the change (or reloads itself), so
    // the file watcher shouldn't reload it again.
    onWrite(changed) {
      if (!store.absolute) return;
      const now = Date.now();
      for (const [path, saved] of recentSourceWrites)
        if (saved.until < now) recentSourceWrites.delete(path);
      for (const [path, raw] of changed)
        if (raw !== null)
          recentSourceWrites.set(store.absolute(path), { until: now + 5000, raw });
    },
  });
}

export function saveCompanyDefinition(request, resolveRoot = companyRoot) {
  return saveDefinition(request, resolveRoot(request.company));
}

export function brainMiddleware(req, res, next) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const path = url.pathname;
  if (
    path !== "/api/companies" &&
    path !== "/api/brain" &&
    !path.startsWith("/api/brain/")
  )
    return next();
  const send = (status, payload) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(payload));
  };
  const host = req.headers.host ?? "";
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))
    return send(403, { error: "Local workspace access only." });
  if (path === "/api/companies") {
    if (req.method !== "GET")
      return send(405, { error: "Method not allowed." });
    try {
      return send(200, listCompanies());
    } catch (error) {
      return send(400, { error: error.message });
    }
  }
  if (path === "/api/brain" || path === "/api/brain/snapshot") {
    if (req.method !== "GET")
      return send(405, { error: "Method not allowed." });
    try {
      const company = url.searchParams.get("company");
      return send(200, { ...readBrain(companyRoot(company)), company });
    } catch (error) {
      return send(400, { error: error.message });
    }
  }
  if (!["/api/brain/save", "/api/brain/move"].includes(path) || req.method !== "POST")
    return send(404, { error: "Not found." });
  let origin;
  try {
    origin = new URL(req.headers.origin);
  } catch {
    return send(403, { error: "Same-origin requests required." });
  }
  if (
    origin.host !== host ||
    origin.protocol !== "http:" ||
    !req.headers["content-type"]?.startsWith("application/json")
  )
    return send(403, { error: "Same-origin JSON requests required." });
  let body = "",
    tooLarge = false;
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 1024 * 1024) {
      tooLarge = true;
      body = "";
    }
  });
  req.on("end", () => {
    if (tooLarge) return send(413, { error: "Definition is too large." });
    try {
      const request = JSON.parse(body);
      const root = companyRoot(request.company);
      // Dragging a Workmap in the tree moves its folder.
      const result =
        path === "/api/brain/move"
          ? moveWorkmap(request, root)
          : saveCompanyDefinition(request);
      // Each folder keeps its own compiled copy. The app's bundled example
      // (src/generated) is rebuilt by `npm run content:build`, never by a save,
      // so the dev server keeps serving one consistent copy of it.
      compileBrain(root, join(root, statePath("generated/brain.json")));
      send(200, result);
    } catch (error) {
      send(error.status ?? 400, { error: error.message });
    }
  });
}
