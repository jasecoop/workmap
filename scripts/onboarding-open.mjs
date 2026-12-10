// Open a business folder in Workmap on this computer, starting Workmap if it
// isn't running. Workmap is started fully detached, so it keeps running after
// the AI session (or terminal) that started it ends.
//
//   npm run -s onboard:open -- <folder> [page]   # start if needed, open the browser
//   npm run -s onboard:stop                      # stop a Workmap started this way
//
// It runs the same server as `workmap <folder>` (so the app must be built:
// npm run build). WORKMAP_PORT changes the port (default 4747);
// WORKMAP_NO_BROWSER=1 only prints the link. The log and process ID are kept
// in .local-tools/ (ignored by Git).
import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { builtStamp, ensureBuilt } from "./build-stamp.mjs";
import { origin, port, publicOrigin, resolveFolder } from "./onboarding-folder.mjs";

const app = resolve(fileURLToPath(new URL("..", import.meta.url)));
const state = join(app, ".local-tools");
const pidFile = join(state, "app.pid");
// The build the running Workmap started with, to restart it after an update.
const runningStampFile = join(state, "app.stamp");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// What's on the port: nothing, Workmap showing this company, Workmap
// showing another folder, or something else.
export async function probe(company, base = origin) {
  try {
    const r = await fetch(`${base}/api/business-mapper?company=${encodeURIComponent(company)}&operation=get`, {
      signal: AbortSignal.timeout(3000),
    });
    const data = await r.json().catch(() => null);
    if (r.ok && data?.company === company) return "ready";
    if (data && typeof data.error === "string") return "unknown-company";
    return "other";
  } catch {
    return "down";
  }
}

const ownPid = () => {
  try {
    const pid = Number(readFileSync(pidFile, "utf8"));
    process.kill(pid, 0);
    return pid;
  } catch {
    return null;
  }
};

export function stopApp() {
  const pid = ownPid();
  if (pid) {
    try {
      process.kill(-pid); // its whole process group
    } catch {
      process.kill(pid);
    }
  }
  rmSync(pidFile, { force: true });
  return !!pid;
}

function startApp(root) {
  mkdirSync(state, { recursive: true });
  const log = openSync(join(state, "app.log"), "a");
  const child = spawn(
    process.execPath,
    [join(app, "bin/workmap.mjs"), root, "--port", String(port), "--strict-port", "--no-open"],
    { cwd: app, detached: true, stdio: ["ignore", log, log], env: process.env },
  );
  child.unref();
  closeSync(log);
  writeFileSync(pidFile, String(child.pid));
  writeFileSync(runningStampFile, builtStamp(app) ?? "");
}

// True when the Workmap this started is serving an older build.
function runningOlderBuild() {
  try {
    return readFileSync(runningStampFile, "utf8").trim() !== (builtStamp(app) ?? "");
  } catch {
    return true; // started before stamps existed
  }
}

function openBrowser(url) {
  const [command, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["cmd", ["/c", "start", "", url]]
        : ["xdg-open", [url]];
  try {
    spawn(command, args, { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
  } catch {
    // No browser here (for example a remote machine); the URL is printed.
  }
}

// `page` is the app route to open, without the leading "#/" (default
// "processes"; onboarding uses "onboarding").
export async function openFolder(folder, { browser = true, page = "processes" } = {}) {
  if (!/^[a-z0-9/-]{1,80}$/.test(page)) throw Error("Choose a page such as processes or onboarding.");
  const { root, id } = await resolveFolder(folder);
  // After an update, build it and restart a Workmap still on the old build.
  ensureBuilt(app, { stdio: "ignore" });
  let status = await probe(id);
  if (status === "ready" && ownPid() && runningOlderBuild()) {
    stopApp();
    await sleep(1000);
    status = "down";
  }
  if (status === "unknown-company" && ownPid()) {
    stopApp(); // showing another folder; restart on this one
    await sleep(1000);
    status = "down";
  }
  if (status === "unknown-company" || status === "other")
    throw Error(
      `Port ${port} is used by another app${status === "unknown-company" ? " (a Workmap started elsewhere)" : ""}. Stop it, or set WORKMAP_PORT.`,
    );
  if (status === "down") {
    if (!existsSync(join(app, "dist/index.html")) || !existsSync(join(app, "node_modules")))
      throw Error("Workmap isn't installed here yet. Run npm ci and npm run build first.");
    startApp(root);
    for (let i = 0; i < 120 && status !== "ready"; i++) {
      await sleep(500);
      status = await probe(id);
    }
    if (status !== "ready") throw Error(`Workmap didn't start. See ${join(state, "app.log")}.`);
  }
  const url = `${publicOrigin}/?company=${encodeURIComponent(id)}#/${page}`;
  if (browser) openBrowser(url);
  return url;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [command, folder, page] = process.argv.slice(2);
  try {
    if (command === "stop") console.log(stopApp() ? "Stopped." : "Not running.");
    else if (command === "open" && folder)
      console.log(
        await openFolder(folder, {
          browser: !(process.env.WORKMAP_NO_BROWSER || process.env.CONTROL_STATION_NO_BROWSER),
          page: page || undefined,
        }),
      );
    else throw Error("Usage: onboarding-open.mjs open <folder> [page] | stop");
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
