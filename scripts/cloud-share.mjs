// Share a Workmap from the local app (#49, ADR 0002). Publishing puts one
// Workmap, and only what it references (workmap-link.mjs), at a public
// link on Workmap Cloud. The files stay on this computer: the link shows the
// copy sent when it was published or last updated, never a sync.
//
// Sharing needs a free Workmap account. The app signs in with a device
// code the person approves in their browser, and keeps the token in
// ~/.workmap/credentials.json (never in the Workmap folder). Each folder
// remembers its links in .workmap/share/links.json.
//
// Workmap Cloud's address comes from WORKMAP_CLOUD_URL. Without it, Share
// says Workmap Cloud isn't available.
import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { referenceText } from "../src/lib/entity-references.mjs";
import { companyRoot } from "./companies.mjs";
import { readWorkspace } from "./read-brain.mjs";
import { linkSnapshot } from "./workmap-link.mjs";
import { folderIdentity } from "./workspace-files.mjs";
import { inStateFolder, readableStatePath, statePath } from "./workspace-layout.mjs";
import { storeOf, walk } from "./workspace-store.mjs";

export const clientId = "workmap-local";
const linksPath = "share/links.json";
const movedPath = "cloud.json";

/** Where this folder went, if it was moved to Workmap Cloud (#45). */
export function readMoved(root) {
  const store = storeOf(root);
  const path = readableStatePath(store, movedPath);
  try {
    return store.isFile(path) ? JSON.parse(store.read(path)) : null;
  } catch {
    return null;
  }
}

// What moves: the folder's text files and Workmap's saved layout. Not
// Workmap's own working files (the compiled map, links, Mapping sessions),
// git, packages or other hidden folders.
function movable(path, entry) {
  const name = path.split("/").at(-1);
  if (name === "node_modules" || name === "MOVED.md") return false;
  if (name.startsWith(".") && ![".workmap", ".control-station", ".gitkeep"].includes(name)) return false;
  return !["generated", "share", "mapper", "onboarding"].some((sub) => inStateFolder(`${path}${entry.directory ? "/" : ""}`, sub)) &&
    !/^\.(workmap|control-station)\/cloud\.json$/.test(path);
}
const decoder = new TextDecoder("utf-8", { fatal: true });

/** The folder's files to move, and the ones that can't (not text). */
export function folderFiles(root) {
  const store = storeOf(root);
  const files = {};
  const skipped = [];
  for (const path of walk(store, ".", (p, e) => !movable(p, e))) {
    try {
      const bytes = readFileSync(store.absolute(path));
      if (bytes.includes(0)) throw new Error("binary");
      files[path] = decoder.decode(bytes);
    } catch {
      skipped.push(path);
    }
  }
  return { files, skipped };
}

const movedNote = (url) => `# This workspace moved to Workmap Cloud

It lives at ${url}. Workmap no longer reads this folder, and changes made here don't reach the cloud copy.

To keep working on it, open it in Workmap Cloud. To work on it with AI, use the workspace's cloud address instead of this folder.
`;
const agentsNote = (url) =>
  `<!-- workmap:moved -->\n> **This workspace moved to Workmap Cloud: ${url}.** This folder is an archived copy. Don't change it; work in the cloud workspace instead.\n\n`;

export function cloudAddress(env = process.env) {
  const value = env.WORKMAP_CLOUD_URL?.trim().replace(/\/+$/, "");
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || ["localhost", "127.0.0.1"].includes(url.hostname) ? url.origin : null;
  } catch {
    return null;
  }
}

const credentialsFile = (env = process.env) =>
  env.WORKMAP_CREDENTIALS ?? join(homedir(), ".workmap", "credentials.json");

export function readCredentials(cloud, env = process.env) {
  try {
    const saved = JSON.parse(readFileSync(credentialsFile(env), "utf8"));
    return saved?.cloud === cloud && typeof saved.token === "string" ? saved : null;
  } catch {
    return null;
  }
}

function saveCredentials(credentials, env = process.env) {
  const file = credentialsFile(env);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(credentials, null, 2) + "\n", { mode: 0o600 });
  try {
    chmodSync(file, 0o600);
  } catch {
    // Windows: the folder's own permissions apply.
  }
}

export function readLinks(root) {
  const store = storeOf(root);
  const path = readableStatePath(store, linksPath);
  try {
    return store.isFile(path) ? JSON.parse(store.read(path)) : {};
  } catch {
    return {};
  }
}

function saveLinks(root, links) {
  storeOf(root).write(statePath(linksPath), JSON.stringify(links, null, 2) + "\n");
}

class ShareError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

async function cloudCall(cloud, path, { token, body, method = body ? "POST" : "GET", fetchImpl = fetch } = {}) {
  let response;
  try {
    response = await fetchImpl(`${cloud}${path}`, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ShareError("Couldn't reach Workmap Cloud. Check your internet connection and try again.", 502);
  }
  const data = await response.json().catch(() => ({}));
  return { status: response.status, ok: response.ok, data };
}

/** What a link to `workmap` would include, for the warning before publishing. */
export function shareSummary(root, workmap) {
  const brain = readWorkspace(root);
  const snapshot = linkSnapshot(brain, workmap);
  return {
    title: referenceText(snapshot.link.title),
    workmaps: snapshot.processes.length,
    records: snapshot.index.length - snapshot.processes.length,
  };
}

/**
 * The share actions, separate from HTTP so they can be tested.
 * `pending` holds the device code between connect and poll.
 */
export function cloudShare({ env = process.env, fetchImpl = fetch } = {}) {
  const pending = new Map();
  const cloud = () => {
    const address = cloudAddress(env);
    if (!address) throw new ShareError("Workmap Cloud isn't available in this version yet.", 503);
    return address;
  };
  const token = () => {
    const saved = readCredentials(cloud(), env);
    if (!saved) throw new ShareError("Sign in to Workmap to share.", 401);
    return saved.token;
  };
  return {
    status(root, workmap) {
      const address = cloudAddress(env);
      const saved = address ? readCredentials(address, env) : null;
      return {
        cloud: address,
        signedIn: Boolean(saved),
        email: saved?.email ?? null,
        moved: readMoved(root),
        link: readLinks(root)[workmap] ?? null,
        ...(workmap ? shareSummary(root, workmap) : {}),
      };
    },
    async connect() {
      const address = cloud();
      const { ok, data } = await cloudCall(address, "/api/auth/device/code", { body: { client_id: clientId }, fetchImpl });
      if (!ok || !data.device_code) throw new ShareError("Workmap Cloud didn't start the sign-in. Try again.", 502);
      const attempt = crypto.randomUUID();
      pending.set(attempt, { device: data.device_code, until: Date.now() + data.expires_in * 1000 });
      const verify = new URL(data.verification_uri, address);
      verify.searchParams.set("user_code", data.user_code);
      return { attempt, userCode: data.user_code, verifyUrl: verify.href, interval: data.interval ?? 5 };
    },
    async poll(attempt) {
      const address = cloud();
      const waiting = pending.get(attempt);
      if (!waiting || waiting.until < Date.now()) {
        pending.delete(attempt);
        throw new ShareError("The sign-in code expired. Start again.", 410);
      }
      const { ok, data } = await cloudCall(address, "/api/auth/device/token", {
        body: { grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: waiting.device, client_id: clientId },
        fetchImpl,
      });
      if (!ok) {
        if (data.error === "authorization_pending" || data.error === "slow_down") return { pending: true };
        pending.delete(attempt);
        throw new ShareError(data.error === "access_denied" ? "Sign-in was cancelled." : "Sign-in didn't work. Start again.", 400);
      }
      pending.delete(attempt);
      const me = await cloudCall(address, "/api/me", { token: data.access_token, fetchImpl });
      saveCredentials({ cloud: address, token: data.access_token, email: me.data.email ?? null }, env);
      return { signedIn: true, email: me.data.email ?? null };
    },
    /** The person's cloud workspaces, for the switcher (#44). Empty when
     * Workmap Cloud isn't set up or they aren't signed in. */
    async workspaces() {
      const address = cloudAddress(env);
      const saved = address ? readCredentials(address, env) : null;
      if (!saved) return { cloud: address, signedIn: false, workspaces: [] };
      const result = await cloudCall(address, "/api/workspaces", { token: saved.token, fetchImpl }).catch(() => null);
      if (!result?.ok || !Array.isArray(result.data))
        return { cloud: address, signedIn: result?.status !== 401, workspaces: [] };
      return {
        cloud: address,
        signedIn: true,
        workspaces: result.data.map((w) => ({ ...w, url: `${address}/?company=${encodeURIComponent(w.id)}#/processes` })),
      };
    },
    signOut() {
      rmSync(credentialsFile(env), { force: true });
      return { signedIn: false };
    },
    /** Publish a Workmap, or update its link with the files as they are now. */
    async publish(root, workmap) {
      const address = cloud();
      const bearer = token();
      const snapshot = linkSnapshot(readWorkspace(root), workmap);
      const title = referenceText(snapshot.link.title);
      const links = readLinks(root);
      let result;
      if (links[workmap]) {
        result = await cloudCall(address, `/api/links/${links[workmap].id}`, { token: bearer, body: { snapshot, title }, fetchImpl });
        // Turned off elsewhere (on the account page): publish a new one.
        if (result.status === 404) result = null;
      }
      result ??= await cloudCall(address, "/api/links", { token: bearer, body: { workmap, title, snapshot }, fetchImpl });
      if (result.status === 401) throw new ShareError("Sign in to Workmap again to share.", 401);
      if (!result.ok) throw new ShareError(result.data.error ?? "Workmap Cloud didn't publish it.", result.status);
      const link = { id: result.data.id, url: result.data.url, published: new Date().toISOString() };
      saveLinks(root, { ...links, [workmap]: link });
      return link;
    },
    /**
     * Move this folder to a new cloud workspace (#45, ADR 0002): upload its
     * files once, then mark the folder as moved. One way: no sync.
     */
    async move(root) {
      const address = cloud();
      const bearer = token();
      if (readMoved(root)) throw new ShareError("This workspace has already moved to Workmap Cloud.", 409);
      readWorkspace(root); // only a folder that compiles moves
      const { files, skipped } = folderFiles(root);
      const name = folderIdentity(root).name;
      const result = await cloudCall(address, "/api/workspaces/import", { token: bearer, body: { name, files }, fetchImpl });
      if (result.status === 401) throw new ShareError("Sign in to Workmap again to move this workspace.", 401);
      if (!result.ok) throw new ShareError(result.data.error ?? "Workmap Cloud didn't take the workspace.", result.status);
      const moved = { workspace: result.data.id, url: result.data.url, movedAt: new Date().toISOString(), skipped };
      const store = storeOf(root);
      store.write(statePath(movedPath), JSON.stringify(moved, null, 2) + "\n");
      store.write("MOVED.md", movedNote(moved.url));
      if (store.isFile("AGENTS.md")) {
        const agents = store.read("AGENTS.md");
        if (!agents.startsWith("<!-- workmap:moved -->")) store.write("AGENTS.md", agentsNote(moved.url) + agents);
      }
      return moved;
    },
    async off(root, workmap) {
      const address = cloud();
      const links = readLinks(root);
      if (!links[workmap]) return { off: true };
      const result = await cloudCall(address, `/api/links/${links[workmap].id}/off`, { token: token(), body: {}, fetchImpl });
      if (!result.ok && result.status !== 404) throw new ShareError(result.data.error ?? "Couldn't turn the link off.", result.status);
      delete links[workmap];
      saveLinks(root, links);
      return { off: true };
    },
  };
}

/** /api/share… on the local server. Local, same-origin requests only. */
export function cloudShareMiddleware(rootOf = companyRoot, share = cloudShare()) {
  return (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith("/api/share")) return next();
    const send = (status, payload) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(payload));
    };
    const host = req.headers.host ?? "";
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return send(403, { error: "Local workspace access only." });
    const run = async (body) => {
      const root = () => rootOf(url.searchParams.get("company") ?? body.company ?? "");
      const workmap = String(url.searchParams.get("workmap") ?? body.workmap ?? "");
      switch (`${req.method} ${url.pathname}`) {
        case "GET /api/share":
          return share.status(root(), workmap);
        case "GET /api/share/workspaces":
          return share.workspaces();
        case "POST /api/share/connect":
          return share.connect();
        case "POST /api/share/connect/poll":
          return share.poll(String(body.attempt ?? ""));
        case "POST /api/share/signout":
          return share.signOut();
        case "POST /api/share/publish":
          return share.publish(root(), workmap);
        case "POST /api/share/off":
          return share.off(root(), workmap);
        case "POST /api/share/move":
          return share.move(root());
        default:
          throw new ShareError("Not found.", 404);
      }
    };
    const finish = (body) =>
      run(body)
        .then((result) => send(200, result))
        .catch((error) => send(error.status ?? 400, { error: error.message }));
    if (req.method === "GET") return void finish({});
    if (req.headers.origin !== `http://${host}` || !req.headers["content-type"]?.startsWith("application/json"))
      return send(403, { error: "Same-origin JSON requests required." });
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) req.destroy();
    });
    req.on("end", () => {
      let body = {};
      try {
        body = JSON.parse(raw || "{}");
      } catch {
        return send(400, { error: "The request wasn't valid JSON." });
      }
      finish(body);
    });
  };
}
