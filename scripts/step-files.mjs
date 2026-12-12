// A step's instructions file: the one file a step follows.
//
// A lifecycle transition can name `file`, a path inside the folder (for
// example a skill's `stages/01-discovery/CONTEXT.md`). When the map is built,
// Workmap reads each file and works out three things for the step window,
// without ever copying the file into the process:
//
// A step can follow one section of a file instead: `SKILL.md#Phase 2`.
//
// - its fingerprint (`hash`), so a step's `summary` can say which version of
//   the file it was made from, and an out-of-date summary is caught;
// - its background files: the Inputs table that ICM-style files start with,
//   listing what the agent loads while it does the step;
// - its numbered Process steps, shown directly when there's no summary.
//
// The file stays the one source of truth: summaries are made from it and are
// never edited by hand.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

/** The fingerprint a summary records: the first 12 hex characters of the
 * file's SHA-256 (`shasum -a 256 <file> | cut -c1-12`). */
export function fileHash(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, 12);
}

const posix = (path) => path.replaceAll("\\", "/");

/** The absolute path of a folder-relative path, or null when it would leave
 * the folder. */
export function insideFolder(root, path) {
  if (typeof path !== "string" || !path.trim() || /^[\\/]|^[a-z]:/i.test(path))
    return null;
  const base = resolve(root);
  const file = resolve(base, path);
  return file === base || !file.startsWith(base + sep) ? null : file;
}

/** One section's lines: from a `## <name>` heading to the next heading of the
 * same or a higher level. */
function section(text, name) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) =>
    new RegExp(`^(#{1,4})\\s+${name}\\b`, "i").test(l.trim()),
  );
  if (start < 0) return [];
  const level = lines[start].trim().match(/^#+/)[0].length;
  const end = lines.findIndex(
    (l, i) => i > start && /^#{1,6}\s/.test(l) && l.match(/^#+/)[0].length <= level,
  );
  return lines.slice(start + 1, end < 0 ? undefined : end);
}

const cells = (row) =>
  row
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

const plain = (text) =>
  text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

/** Where a path a file mentions points: next to the file first, then the
 * nearest folder above it that has it (ICM writes `/_core/CONVENTIONS.md` for
 * its repository root; skills write `${CLAUDE_SKILL_DIR}/../other-skill/...`).
 * Null when it would leave the folder. */
function locate(root, file, path) {
  const base = resolve(root);
  const clean = path.replace(/^\$\{?CLAUDE_SKILL_DIR\}?\//, "").replace(/^\.\//, "");
  const inside = (target) => target === base || target.startsWith(base + sep);
  const candidates = clean.startsWith("/") ? [] : [resolve(dirname(file), clean)];
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    candidates.push(join(dir, clean));
    if (dir === base || dirname(dir) === dir) break;
  }
  const found = candidates.find((c) => inside(c) && existsSync(c));
  if (found) return found;
  const near = candidates[0];
  return near && inside(near) ? near : null;
}

function entry(root, target, written, why, scope) {
  const exists = Boolean(target && existsSync(target));
  return {
    written,
    path: target ? posix(relative(root, target)) : null,
    exists,
    folder: exists && statSync(target).isDirectory(),
    why,
    scope,
  };
}

/** The files a step loads as background. An ICM-style `## Inputs` table
 * lists them (path, Section/Scope, Why); otherwise they are the existing
 * files the step's text names in backticks ("Load `references/x.md` when…"),
 * each with the sentence that names it as its why. */
export function backgroundFiles(root, file, text) {
  const rows = section(text, "Inputs").filter((l) => l.trim().startsWith("|"));
  if (rows.length >= 2) {
    const head = cells(rows[0]).map((c) => c.toLowerCase());
    const column = (pattern) => head.findIndex((h) => pattern.test(h));
    const why = column(/why/);
    const scope = column(/section|scope/);
    const found = [];
    for (const row of rows.slice(1)) {
      if (/^\|?\s*:?-{2,}/.test(row.trim())) continue;
      const values = cells(row);
      const path = values
        .flatMap((c) => [...c.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()))
        .find((p) => /[/.]/.test(p) && !/\s/.test(p));
      if (!path) continue;
      found.push(
        entry(
          root,
          locate(root, file, path),
          path,
          why >= 0 ? plain(values[why] ?? "") : "",
          scope >= 0 ? plain(values[scope] ?? "") : "",
        ),
      );
    }
    return found;
  }
  const seen = new Set([resolve(file)]);
  const found = [];
  const sentences = text
    .replace(/```[\s\S]*?```/g, " ")
    .split(/\n\s*\n/)
    .flatMap((p) => p.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z`*(])/));
  for (const sentence of sentences)
    for (const [, path] of sentence.matchAll(/`([^`\s]+\.(?:md|json|ya?ml|txt|csv|py|sh))`/g)) {
      const target = locate(root, file, path);
      if (!target || !existsSync(target) || seen.has(target)) continue;
      seen.add(target);
      found.push(entry(root, target, path, plain(sentence).slice(0, 240), "Named in the step"));
    }
  return found;
}

/** The file's numbered Process steps, as plain lines; for a section with no
 * Process heading, its own numbered lines. */
export function processSteps(text, ownLines = false) {
  const lines = section(text, "Process");
  return (lines.length || !ownLines ? lines : text.split(/\r?\n/))
    .map((l) => l.match(/^\d+\.\s+(.*)$/)?.[1])
    .filter(Boolean)
    .map(plain);
}

/** One heading's section of a file: the heading whose text starts with
 * `anchor` (any case), down to the next heading of the same or a higher
 * level. Null when there's no such heading. */
export function headingSection(text, anchor) {
  const want = plain(anchor).toLowerCase();
  const lines = text.split(/\r?\n/);
  let fenced = false;
  const headings = lines.map((l) => {
    if (/^\s*```/.test(l)) fenced = !fenced;
    const m = !fenced && l.match(/^(#{1,6})\s+(.*)$/);
    return m ? { level: m[1].length, text: plain(m[2]).toLowerCase() } : null;
  });
  const start = headings.findIndex((h) => h && h.text.startsWith(want));
  if (start < 0) return null;
  const end = headings.findIndex(
    (h, i) => i > start && h && h.level <= headings[start].level,
  );
  return lines.slice(start, end < 0 ? undefined : end).join("\n").trimEnd() + "\n";
}

/** A step's `file`: a path, optionally with `#Heading` for one section. */
export function splitFile(value) {
  const at = value.indexOf("#");
  return at < 0
    ? [value, null]
    : [value.slice(0, at), value.slice(at + 1).trim() || null];
}

/** A table's rows under a heading, keyed by lower-case column name. */
function table(text, name) {
  const rows = section(text, name).filter((l) => l.trim().startsWith("|"));
  if (rows.length < 2) return [];
  const head = cells(rows[0]).map((c) => c.toLowerCase());
  return rows
    .slice(1)
    .filter((row) => !/^\|?\s*:?-{2,}/.test(row.trim()))
    .map((row) => {
      const values = cells(row);
      return Object.fromEntries(head.map((h, i) => [h, values[i] ?? ""]));
    });
}
const column = (row, pattern) =>
  Object.entries(row).find(([key]) => pattern.test(key))?.[1] ?? "";
const firstPath = (text) =>
  [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()).find((p) => /[/.]/.test(p) && !/\s/.test(p));

/** Where a path the step writes lands. A path starting with `./` is in the
 * project the agent runs in (a business's `./brand/` folder), not this one. */
function outputEntry(root, file, written, format = "") {
  const clean = written.replace(/^\$\{?CLAUDE_SKILL_DIR\}?\//, "");
  const project = clean.startsWith("./");
  const target = project ? null : resolve(dirname(file), clean);
  const inside =
    target && (target === resolve(root) || target.startsWith(resolve(root) + sep));
  return {
    written,
    name: clean.replace(/\/$/, "").split("/").at(-1) + (clean.endsWith("/") ? "/" : ""),
    path: project ? clean.replace(/^\.\//, "") : inside ? posix(relative(root, target)) : null,
    project,
    format: plain(format),
  };
}

/** What a step produces: its `## Outputs` table (Artifact, Location, Format),
 * or else the files its text says it writes or saves. */
export function stepOutputs(root, file, text) {
  const rows = table(text, "Outputs");
  if (rows.length)
    return rows.flatMap((row) => {
      const path = firstPath(column(row, /location|file|path/));
      return path
        ? [{ ...outputEntry(root, file, path, column(row, /format/)), artifact: plain(column(row, /artifact|name/)) }]
        : [];
    });
  const found = new Map();
  const sentences = text
    .replace(/```[\s\S]*?```/g, " ")
    .split(/\n\s*\n/)
    .flatMap((p) => p.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z`*(])/));
  for (const sentence of sentences) {
    if (!/\b(write|writes|written|save|saves|saved|append|appends)\b/i.test(sentence)) continue;
    for (const [, path] of sentence.matchAll(/`(\.?\/?[^`\s]+(?:\.(?:md|json|ya?ml|txt|csv|html|tsx?)|\/))`/g))
      // A skill writes into the project it runs in, never into its own folder.
      if (!found.has(path))
        found.set(path, { ...outputEntry(root, file, path.startsWith("./") ? path : `./${path}`), written: path, artifact: "" });
  }
  return [...found.values()];
}

/** Read every step file in the folder's processes. Returns
 * `{ [processId]: { [containerId/transitionId]: info } }` and throws when a
 * step names a file (or a section) that isn't in the folder. A step that
 * follows one section is fingerprinted on that section alone, so editing
 * another part of the file doesn't make its summary out of date. Inputs that
 * aren't in the folder are matched to the earlier steps whose outputs they
 * are, so the map can show what each step hands to the next. */
export function readStepFiles(root, processes) {
  const result = {};
  const all = [];
  for (const process of processes)
    for (const c of process.lifecycle?.containers ?? [])
      for (const t of [
        ...(c.transitions ?? []),
        // A decision follows a file the same way, keyed decision:<id>.
        ...(c.decisions ?? []).map((d) => ({ ...d, id: `decision:${d.id}`, title: d.question })),
      ]) {
        if (t.file == null) continue;
        const where = `“${t.title}” in ${process.id}`;
        const [path, anchor] = splitFile(t.file);
        const file = insideFolder(root, path);
        if (!file)
          throw Error(`${where}: file ${path} must be a path inside the folder.`);
        if (!existsSync(file) || !statSync(file).isFile())
          throw Error(`${where}: file ${path} was not found in the folder.`);
        const whole = readFileSync(file, "utf8");
        const text = anchor ? headingSection(whole, anchor) : whole;
        if (text === null)
          throw Error(`${where}: ${path} has no heading starting “${anchor}”.`);
        const hash = fileHash(text);
        const of = t.summary?.of;
        const info = {
          file: t.file,
          path: posix(relative(root, file)),
          section: anchor,
          text,
          lines: text.split(/\r?\n/).length,
          hash,
          summary: !t.summary ? "none" : of === hash ? "fresh" : "stale",
          background: backgroundFiles(root, file, text).map((b) => ({ ...b, from: [] })),
          outputs: stepOutputs(root, file, text).map((o) => ({ ...o, usedBy: [] })),
          steps: processSteps(text, Boolean(anchor)),
        };
        (result[process.id] ??= {})[`${c.id}/${t.id}`] = info;
        all.push({ ref: { process: process.id, key: `${c.id}/${t.id}`, title: t.title }, info });
      }
  // Join each input that a step doesn't find in the folder to the steps
  // that write it (the same file, or a file inside the same folder).
  const same = (input, output) =>
    output.path &&
    (input === output.path ||
      output.path.startsWith(input.replace(/\/$/, "") + "/"));
  for (const reader of all)
    for (const input of reader.info.background) {
      if (!input.path) continue;
      for (const writer of all) {
        if (writer === reader) continue;
        const outputs = writer.info.outputs.filter((o) => same(input.path, o));
        if (!outputs.length) continue;
        input.from.push(writer.ref);
        for (const o of outputs)
          if (!o.usedBy.some((u) => u.key === reader.ref.key && u.process === reader.ref.process))
            o.usedBy.push(reader.ref);
      }
    }
  return result;
}

/** The summary a step may carry, checked when the process compiles. */
export function checkSummary(summary, title) {
  const fail = (message) => {
    throw Error(`summary on “${title}” ${message}`);
  };
  if (summary === undefined) return;
  if (!summary || typeof summary !== "object" || Array.isArray(summary))
    fail("must be a mapping with text and of");
  if (typeof summary.text !== "string" || !summary.text.trim())
    fail("needs text: one plain sentence for people");
  if (typeof summary.of !== "string" || !/^[0-9a-f]{12,64}$/.test(summary.of))
    fail("needs of: the file's fingerprint (shasum -a 256 <file> | cut -c1-12)");
  if (
    summary.points !== undefined &&
    !(
      Array.isArray(summary.points) &&
      summary.points.every((p) => typeof p === "string" && p.trim())
    )
  )
    fail("points must be a list of short lines");
  if (summary.by !== undefined && typeof summary.by !== "string")
    fail("by must be text, such as Claude Code");
}

// Open the folder holding a step's file in the computer's file manager.
// Local only; the path must be inside the selected folder.
export function revealMiddleware(rootOf) {
  return async (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/api/step-file/reveal") return next();
    const send = (status, payload) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(payload));
    };
    const host = req.headers.host ?? "";
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))
      return send(403, { error: "Local workspace access only." });
    if (req.method !== "POST") return send(405, { error: "Method not allowed." });
    let root;
    try {
      root = rootOf(url.searchParams.get("company") ?? "");
    } catch (error) {
      return send(400, { error: error.message });
    }
    const file = insideFolder(root, splitFile(url.searchParams.get("path") ?? "")[0]);
    if (!file || !existsSync(file))
      return send(404, { error: "That file isn't in this folder." });
    const { spawn } = await import("node:child_process");
    const [command, args] =
      process.platform === "darwin"
        ? ["open", ["-R", file]]
        : process.platform === "win32"
          ? ["explorer", [`/select,${file}`]]
          : ["xdg-open", [dirname(file)]];
    const child = spawn(command, args, { stdio: "ignore", detached: true });
    child.on("error", () =>
      send(501, { error: "This computer has no file manager to open.", file }),
    );
    child.on("spawn", () => {
      child.unref();
      send(200, { file });
    });
  };
}
