// Which version of Workmap the build in dist/ came from, so an update (git
// pull, then npm ci) rebuilds it and a running Workmap on an older build is
// restarted. The stamp is the git commit; without git there's nothing to
// compare, and a build is only made when there isn't one.
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const stampFile = (app) => join(app, "dist/.build-stamp");

/** The commit this checkout is on, or null outside git. */
export function sourceStamp(app) {
  try {
    return execSync("git rev-parse HEAD", { cwd: app, stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

/** The commit the current build was made from, or null if unknown. */
export function builtStamp(app) {
  try {
    return readFileSync(stampFile(app), "utf8").trim() || null;
  } catch {
    return null;
  }
}

export const isBuilt = (app) =>
  ["dist/index.html", "dist-server/server.js"].every((f) => existsSync(join(app, f)));

/** True when there's no build, or it was made from another commit. */
export function needsBuild(app) {
  if (!isBuilt(app)) return true;
  const source = sourceStamp(app);
  return !!source && source !== builtStamp(app);
}

/**
 * Build when needed and dev dependencies are installed (they're needed to
 * build). Returns true when it built.
 */
export function ensureBuilt(app, { stdio = "inherit" } = {}) {
  if (!needsBuild(app) || !existsSync(join(app, "node_modules/vite"))) return false;
  execSync("npm run build", { cwd: app, stdio });
  const source = sourceStamp(app);
  if (source) writeFileSync(stampFile(app), source + "\n");
  return true;
}
