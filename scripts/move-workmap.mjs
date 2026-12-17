// Move a Workmap's folder: the tree in Workmap is the folders on disk, so
// dragging a Workmap under another moves its folder there.
//
//   processes/new-workmap/        → processes/workmap-ai/new-workmap/
//   processes/lay-out-the-steps/  → processes/workmap-ai/add-a-step/lay-out-the-steps/
//
// Under a sub-process, the folder goes in one named after that sub-process.
// Workmaps point at each other by ID, so nothing that refers to the moved
// Workmap changes. What does change is paths: step `file:` entries anywhere
// in the folder that point inside the moved folder, and relative Markdown
// links in the moved files. Both are rewritten. If the folder doesn't
// compile afterwards, everything is put back.
import { readWorkspace as readBrain } from "./read-brain.mjs";
import { rebaseMarkdownLinks } from "./markdown-paths.mjs";
import { joinPath, parentPath, storeOf } from "./workspace-store.mjs";

class MoveError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const slash = (p) => p.replaceAll("\\", "/");
const folderOf = (source) =>
  /(^|\/)process\.md$/.test(slash(source)) ? parentPath(slash(source)) : null;
const basename = (path) => path.split("/").at(-1);

function markdownFiles(store, dir, out = []) {
  for (const entry of store.list(dir)) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const path = joinPath(dir, entry.name);
    if (entry.directory) markdownFiles(store, path, out);
    else if (entry.name.endsWith(".md")) out.push(path);
  }
  return out;
}

/** Where the folder would go: the target Workmap's folder, plus the
 * sub-process's folder when one is named. Null means the top level. */
function destination(brain, moving, to) {
  if (!to) return "processes";
  const target = brain.processes.find((p) => p.id === to.process);
  if (!target) throw new MoveError(`No Workmap called ${to.process}.`);
  const folder = folderOf(target.source);
  if (!folder) throw new MoveError(`${target.title} isn't in a folder of its own.`);
  if (target.id === moving.id) throw new MoveError("A Workmap can't go inside itself.");
  if (!to.container) return folder;
  const sub = (target.lifecycle?.containers ?? []).find(
    (c) => c.id === to.container && c.parent,
  );
  if (!sub) throw new MoveError(`${target.title} has no sub-process ${to.container}.`);
  return `${folder}/${sub.id}`;
}

/** Rewrite `old/…` to `new/…` in step `file:` lines (YAML), and the
 * relative links in files that moved. */
function rewritePaths(store, from, to, movedFiles) {
  const changed = new Map();
  const prefix = (value) =>
    value === from || value.startsWith(`${from}/`) ? to + value.slice(from.length) : null;
  for (const file of markdownFiles(store, "processes")) {
    const raw = store.read(file);
    const next = raw.replace(
      /^(\s*file:\s*)(["']?)([^"'\n#]+)((?:#[^"'\n]*)?)\2\s*$/gm,
      (line, key, quote, path, anchor) => {
        const moved = prefix(path.trim());
        return moved ? `${key}${quote}${moved}${anchor}${quote}` : line;
      },
    );
    if (next !== raw) changed.set(file, { before: raw, after: next });
  }
  // A moved file's relative links still point where they did.
  for (const [oldRel, newRel] of movedFiles) {
    const file = newRel;
    const raw = changed.get(file)?.after ?? store.read(file);
    const next = rebaseMarkdownLinks(raw, oldRel, newRel);
    if (next !== raw)
      changed.set(file, { before: changed.get(file)?.before ?? raw, after: next });
  }
  for (const [file, { after }] of changed) store.write(file, after);
  return changed;
}

/** Move one Workmap's folder under another Workmap (or one of its
 * sub-processes), or to the top level when `to` is null. */
export function moveWorkmap({ id, to = null, revision }, root) {
  const store = storeOf(root);
  const brain = readBrain(store);
  if (revision !== undefined && revision !== brain.revision)
    throw new MoveError(
      "The folder has changed since this page loaded. Reload, then drag again.",
      409,
    );
  const moving = brain.processes.find((p) => p.id === id);
  if (!moving) throw new MoveError(`No Workmap called ${id}.`);
  const from = folderOf(moving.source);
  if (!from || from === "processes")
    throw new MoveError(`${moving.title} isn't in a folder of its own, so it can't be moved.`);
  const parent = destination(brain, moving, to);
  if (parent === from || parent.startsWith(`${from}/`))
    throw new MoveError("A Workmap can't go inside itself or one of its own Workmaps.");
  const dest = `${parent}/${basename(from)}`;
  if (dest === from) return { moved: false, from, to: dest, revision: brain.revision };
  if (store.exists(dest))
    throw new MoveError(`There's already a folder at ${dest}. Rename one of them first.`, 409);

  const movedFiles = markdownFiles(store, from).map((rel) => [rel, dest + rel.slice(from.length)]);
  store.rename(from, dest);
  let changed = new Map();
  try {
    changed = rewritePaths(store, from, dest, movedFiles);
    const after = readBrain(store);
    // An empty sub-process folder left behind is tidied away.
    let left = parentPath(from);
    while (
      left.startsWith("processes/") &&
      store.isDirectory(left) &&
      !store.list(left).length
    ) {
      store.remove(left);
      left = parentPath(left);
    }
    return { moved: true, from, to: dest, revision: after.revision };
  } catch (error) {
    for (const [file, { before }] of changed)
      if (store.exists(file)) store.write(file, before);
    store.rename(dest, from);
    throw new MoveError(`Moving ${moving.title} would break the folder, so nothing changed: ${error.message}`);
  }
}
