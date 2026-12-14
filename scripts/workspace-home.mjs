// The workspace home: what the page needs to know about the folder itself
// (where it is, what it's for, when each Workmap last changed), and linking
// another project to it with WORKMAP.md so the AI there can find the
// Workmaps. Local only: the browser never sees a path it didn't ask for.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, join, relative, resolve, sep } from "node:path";
import { parse } from "yaml";
import { companyRoot } from "./companies.mjs";
import { configurationPath } from "./workspace-layout.mjs";

/** A path as people read it: the home folder written as ~. */
export function displayPath(path, home = homedir()) {
  const full = resolve(path);
  const rel = relative(home, full);
  if (home && rel && !rel.startsWith("..") && !rel.startsWith(sep))
    return `~/${rel.replaceAll("\\", "/")}`;
  return full;
}

const splitFrontmatter = (raw) => {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
  if (!match) return [{}, raw];
  try {
    const data = parse(match[1]);
    return [data && typeof data === "object" ? data : {}, match[2]];
  } catch {
    return [{}, match[2]];
  }
};

/** One line saying what the workspace is for: its `summary`, or the first
 * paragraph under its title. */
function describe(meta, body) {
  for (const key of ["summary", "description"])
    if (typeof meta[key] === "string" && meta[key].trim()) return meta[key].trim();
  const paragraph = body
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .find((p) => p && !p.startsWith("#"));
  if (!paragraph) return "";
  // The first sentence: the page has room for one line.
  const text = paragraph.replace(/\s+/g, " ");
  return text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
}

/** The folder's name, description and path, and when each process file last
 * changed (by its source path). */
export function workspaceInfo(root) {
  const config = join(root, configurationPath(root));
  const [meta, body] = existsSync(config)
    ? splitFrontmatter(readFileSync(config, "utf8"))
    : [{}, ""];
  const updated = {};
  const processes = join(root, "processes");
  if (existsSync(processes))
    for (const entry of readdirSync(processes, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const file = join(processes, entry.name, "process.md");
      if (existsSync(file))
        updated[`processes/${entry.name}/process.md`] = statSync(file).mtime.toISOString();
    }
  const name = typeof meta.title === "string" ? meta.title : basename(resolve(root));
  return {
    name,
    description: describe(meta, body),
    path: resolve(root),
    displayPath: displayPath(root),
    updated,
    // What "Copy WORKMAP.md" puts on the clipboard.
    workmapFile: workmapMarkdown(root, name),
  };
}

// --- Linking another project -------------------------------------------

export const workmapFile = "WORKMAP.md";
const pointer = `@${workmapFile}`;
const pointerNote = `See ${workmapFile}: where this project's Workmaps are and what to read first.`;

/** The WORKMAP.md written into a project: where the Workmaps are, and to read
 * the folder's AGENTS.md before anything else. */
export function workmapMarkdown(root, name = basename(resolve(root))) {
  const folder = resolve(root);
  return `# Workmaps

This project's Workmaps are in a separate folder: **${name}**.

- Folder: \`${folder}\`
- Read \`${join(folder, "AGENTS.md")}\` first. It says how the folder is laid out and how to work in it.
- Each Workmap is a process in \`processes/<id>/process.md\`, with the people, tools and agents it uses.
- Read the Workmaps when a task touches how this work is done. Change them only when asked, and follow that folder's AGENTS.md when you do.

Written by Workmap (\`npx workmap link\`). Running it again keeps this file up to date.
`;
}

/** Add a line to a Markdown file unless it's there already. Creates the file
 * if it's missing. Returns whether it changed anything. */
function ensureLine(file, line, heading) {
  if (!existsSync(file)) {
    writeFileSync(file, `${heading}\n\n${line}\n`);
    return "created";
  }
  const text = readFileSync(file, "utf8");
  if (text.split(/\r?\n/).some((l) => l.trim() === line)) return null;
  writeFileSync(file, `${text}${text.endsWith("\n") || !text ? "" : "\n"}\n${line}\n`);
  return "updated";
}

/** Give Claude Code read access to the Workmap folder from the project. */
function ensureAdditionalDirectory(file, folder) {
  let settings = {};
  const existed = existsSync(file);
  if (existed) {
    const raw = readFileSync(file, "utf8");
    try {
      settings = raw.trim() ? JSON.parse(raw) : {};
    } catch {
      throw new Error(`${file} isn't valid JSON, so it was left alone. Fix it and link again.`);
    }
    if (!settings || typeof settings !== "object" || Array.isArray(settings))
      throw new Error(`${file} isn't a JSON object, so it was left alone.`);
  }
  const permissions =
    settings.permissions && typeof settings.permissions === "object"
      ? settings.permissions
      : {};
  const dirs = Array.isArray(permissions.additionalDirectories)
    ? permissions.additionalDirectories
    : [];
  if (dirs.some((d) => typeof d === "string" && resolve(d) === folder)) return null;
  settings.permissions = { ...permissions, additionalDirectories: [...dirs, folder] };
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, JSON.stringify(settings, null, 2) + "\n");
  return existed ? "updated" : "created";
}

/** Link a project folder to a Workmap folder. Safe to run again: it only
 * writes what's missing or out of date, and says what it changed. */
export function linkProject(project, root, name) {
  const target = resolve(project);
  const folder = resolve(root);
  if (!existsSync(target) || !statSync(target).isDirectory())
    throw new Error(`No folder at ${target}.`);
  if (target === folder)
    throw new Error("That's the Workmap folder itself. Choose the project you work in.");
  const changes = [];
  const note = (path, change) => change && changes.push({ path, change });

  const workmap = join(target, workmapFile);
  const content = workmapMarkdown(folder, name);
  if (!existsSync(workmap)) {
    writeFileSync(workmap, content);
    note(workmapFile, "created");
  } else if (readFileSync(workmap, "utf8") !== content) {
    writeFileSync(workmap, content);
    note(workmapFile, "updated");
  }
  // Claude Code imports @-mentioned files from CLAUDE.md; other tools read
  // AGENTS.md, where a plain sentence points to it.
  note("CLAUDE.md", ensureLine(join(target, "CLAUDE.md"), pointer, "# CLAUDE.md"));
  note("AGENTS.md", ensureLine(join(target, "AGENTS.md"), pointerNote, "# AGENTS.md"));
  note(
    ".claude/settings.json",
    ensureAdditionalDirectory(join(target, ".claude", "settings.json"), folder),
  );
  return { project: target, changes };
}

// --- HTTP ---------------------------------------------------------------

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 64_000) throw new Error("Request too large.");
  }
  return body ? JSON.parse(body) : {};
}

/** GET /api/workspace, POST /api/workspace/reveal, POST /api/workspace/link. */
export function workspaceHomeMiddleware(rootOf = companyRoot) {
  return async (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/api/workspace" && !url.pathname.startsWith("/api/workspace/"))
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
    let root;
    try {
      root = rootOf(url.searchParams.get("company") ?? "");
    } catch (error) {
      return send(400, { error: error.message });
    }
    try {
      if (url.pathname === "/api/workspace") {
        if (req.method !== "GET") return send(405, { error: "Method not allowed." });
        return send(200, workspaceInfo(root));
      }
      if (req.method !== "POST") return send(405, { error: "Method not allowed." });
      if (url.pathname === "/api/workspace/link") {
        const { project } = await readJson(req);
        if (typeof project !== "string" || !project.trim())
          return send(400, { error: "Give the project folder's path." });
        const expanded = project.trim().replace(/^~(?=$|[\\/])/, homedir());
        return send(200, linkProject(expanded, root, workspaceInfo(root).name));
      }
      if (url.pathname === "/api/workspace/reveal") {
        const { spawn } = await import("node:child_process");
        const command =
          process.platform === "darwin"
            ? "open"
            : process.platform === "win32"
              ? "explorer"
              : "xdg-open";
        const child = spawn(command, [resolve(root)], { stdio: "ignore", detached: true });
        child.on("error", () =>
          send(501, { error: "This computer has no file manager to open.", path: resolve(root) }),
        );
        child.on("spawn", () => {
          child.unref();
          send(200, { path: resolve(root) });
        });
        return;
      }
      return send(404, { error: "Not found." });
    } catch (error) {
      return send(400, { error: error.message });
    }
  };
}
