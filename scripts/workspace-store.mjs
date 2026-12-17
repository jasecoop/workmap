// Where a workspace's files live. Every read and write of a Workmap folder
// goes through a store, so the same code runs on a folder on disk (the local
// app), in memory (tests) and in Workmap Cloud (one Durable Object per
// workspace; ADR 0004).
//
// A store is synchronous and takes folder-relative paths with forward
// slashes ("processes/returns/process.md"; "." is the folder itself):
//
//   name                   the folder's name, for fallbacks
//   exists(path)           a file or folder is there
//   isFile(path), isDirectory(path)
//   read(path)             the file's text (throws when missing)
//   write(path, text)      creates parent folders; replaces atomically
//   remove(path)           a file, or an empty folder
//   rename(from, to)       a file or a whole folder
//   list(path)             [{ name, directory }] sorted by name; [] if absent
//   stamp(path)            changes whenever the file changes; null if absent
//   modified(path)         ISO time of the last change, or null
//
// Only the disk store imports node:fs. The rest of the core works on any
// store, so it never touches the disk directly.
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";

export class StoreError extends Error {
  constructor(message, status = 400, code) {
    super(message);
    this.status = status;
    if (code) this.code = code;
  }
}

/** A folder-relative path, tidied: forward slashes, no `.` parts, no
 * trailing slash. "." is the folder itself. Throws for a path that would
 * leave the folder. */
export function cleanPath(path) {
  if (typeof path !== "string") throw new StoreError("A path must be text.");
  const parts = [];
  if (/^[\\/]|^[a-z]:/i.test(path))
    throw new StoreError("Path must stay inside the workspace.");
  for (const part of path.replaceAll("\\", "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!parts.length)
        throw new StoreError("Path must stay inside the workspace.");
      parts.pop();
    } else parts.push(part);
  }
  return parts.length ? parts.join("/") : ".";
}

/** The folder a path is in ("." at the top). */
export function parentPath(path) {
  const p = cleanPath(path);
  const at = p.lastIndexOf("/");
  return at < 0 ? "." : p.slice(0, at);
}

/** `a` and `b` joined and tidied. */
export function joinPath(...parts) {
  return cleanPath(parts.filter((p) => p && p !== ".").join("/") || ".");
}

/** Every file under a folder, as folder-relative paths, sorted. */
export function walk(store, dir = ".", skip = () => false) {
  const out = [];
  for (const entry of store.list(dir)) {
    const path = joinPath(dir, entry.name);
    if (skip(path, entry)) continue;
    if (entry.directory) out.push(...walk(store, path, skip));
    else out.push(path);
  }
  return out;
}

const missing = (path) =>
  new StoreError(`No file at ${path}.`, 404, "ENOENT");

// ---- On disk -------------------------------------------------------------

const diskStores = new Map();

/** The store for a folder on disk. Paths that leave the folder are refused.
 * Reads follow symlinks (a folder may link in a shared skill); writes never
 * go through one. */
export function fsStore(root) {
  const base = resolve(root);
  const cached = diskStores.get(base);
  if (cached) return cached;
  const plain = (path) => {
    const p = cleanPath(path);
    return p === "." ? base : join(base, ...p.split("/"));
  };
  const full = (path) => {
    const p = cleanPath(path);
    if (p === ".") return base;
    let cursor = base;
    for (const part of p.split("/")) {
      cursor = join(cursor, part);
      try {
        if (lstatSync(cursor).isSymbolicLink())
          throw new StoreError(
            "Symlinked files aren't supported. Copy linked files into this workspace instead.",
          );
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        break;
      }
    }
    return cursor === base ? base : join(base, ...p.split("/"));
  };
  const stat = (path) => {
    try {
      return statSync(plain(path));
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
      throw error;
    }
  };
  const store = {
    kind: "disk",
    name: basename(base) || "workspace",
    root: base,
    /** The file's path on this computer (disk stores only). Refuses a path
     * through a symlink, since callers use it to write. */
    absolute: full,
    exists: (path) => existsSync(plain(path)),
    isFile: (path) => Boolean(stat(path)?.isFile()),
    isDirectory: (path) => Boolean(stat(path)?.isDirectory()),
    read(path) {
      try {
        return readFileSync(plain(path), "utf8");
      } catch (error) {
        if (error.code === "ENOENT") throw missing(path);
        throw error;
      }
    },
    write(path, text) {
      const file = full(path);
      mkdirSync(join(file, ".."), { recursive: true });
      const temp = full(`${cleanPath(path)}.tmp-${process.pid}`);
      writeFileSync(temp, text);
      renameSync(temp, file);
    },
    remove(path) {
      const s = stat(path);
      if (!s) return;
      if (s.isDirectory()) rmdirSync(full(path));
      else unlinkSync(full(path));
    },
    rename(from, to) {
      if (!stat(from)) throw missing(from);
      const target = full(to);
      mkdirSync(join(target, ".."), { recursive: true });
      renameSync(full(from), target);
    },
    list(path) {
      const dir = plain(path);
      if (!stat(path)?.isDirectory()) return [];
      return readdirSync(dir, { withFileTypes: true })
        .map((e) => {
          if (!e.isSymbolicLink()) return { name: e.name, directory: e.isDirectory() };
          const target = stat(`${cleanPath(path)}/${e.name}`);
          return target ? { name: e.name, directory: target.isDirectory() } : null;
        })
        .filter(Boolean)
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    },
    stamp(path) {
      const s = stat(path);
      return s ? `${s.mtimeMs}:${s.ctimeMs}:${s.size}` : null;
    },
    modified(path) {
      return stat(path)?.mtime.toISOString() ?? null;
    },
  };
  diskStores.set(base, store);
  return store;
}

// ---- In memory -----------------------------------------------------------

/** A store held in memory: `files` maps paths to text. Folders exist while
 * they hold a file (or were made by a write). Used by tests, and as the shape
 * the cloud store follows. */
export function memoryStore(files = {}, { name = "workspace", now = () => new Date() } = {}) {
  const data = new Map(); // path → { text, version, at }
  const dirs = new Set(["."]);
  let clock = 0;
  const addDirs = (path) => {
    for (let dir = parentPath(path); !dirs.has(dir); dir = parentPath(dir))
      dirs.add(dir);
  };
  const put = (path, text) => {
    const p = cleanPath(path);
    if (dirs.has(p)) throw new StoreError(`${p} is a folder.`);
    data.set(p, { text: String(text), version: ++clock, at: now().toISOString() });
    addDirs(p);
  };
  for (const [path, text] of Object.entries(files)) put(path, text);
  const under = (dir) => (p) => dir === "." || p.startsWith(`${dir}/`);
  return {
    kind: "memory",
    name,
    exists: (path) => data.has(cleanPath(path)) || dirs.has(cleanPath(path)),
    isFile: (path) => data.has(cleanPath(path)),
    isDirectory: (path) => dirs.has(cleanPath(path)),
    read(path) {
      const file = data.get(cleanPath(path));
      if (!file) throw missing(path);
      return file.text;
    },
    write: put,
    remove(path) {
      const p = cleanPath(path);
      if (data.delete(p)) return;
      if (!dirs.has(p) || p === ".") return;
      if ([...data.keys(), ...dirs].some((q) => q !== p && under(p)(q)))
        throw new StoreError(`${p} isn't empty.`);
      dirs.delete(p);
    },
    rename(from, to) {
      const a = cleanPath(from),
        b = cleanPath(to);
      if (data.has(a)) {
        const file = data.get(a);
        data.delete(a);
        put(b, file.text);
        return;
      }
      if (!dirs.has(a) || a === ".") throw missing(from);
      const move = (p) => b + p.slice(a.length);
      for (const p of [...data.keys()].filter(under(a))) {
        const file = data.get(p);
        data.delete(p);
        put(move(p), file.text);
      }
      for (const d of [...dirs].filter((d) => d === a || under(a)(d))) {
        dirs.delete(d);
        dirs.add(move(d));
      }
      addDirs(b);
    },
    list(path) {
      const dir = cleanPath(path);
      if (!dirs.has(dir)) return [];
      const prefix = dir === "." ? "" : `${dir}/`;
      const seen = new Map();
      for (const p of data.keys())
        if (p.startsWith(prefix) && !p.slice(prefix.length).includes("/"))
          seen.set(p.slice(prefix.length), false);
      for (const d of dirs)
        if (d !== dir && d.startsWith(prefix) && !d.slice(prefix.length).includes("/"))
          seen.set(d.slice(prefix.length), true);
      return [...seen]
        .map(([name, directory]) => ({ name, directory }))
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    },
    stamp: (path) => {
      const file = data.get(cleanPath(path));
      return file ? String(file.version) : null;
    },
    modified: (path) => data.get(cleanPath(path))?.at ?? null,
    /** Every file, for tests and downloads. */
    files: () => Object.fromEntries([...data].map(([p, f]) => [p, f.text]).sort()),
  };
}

// ---- Staged changes ------------------------------------------------------

/** Changes kept on top of another store until `commit()`. A save stages its
 * edits here, checks the folder still compiles, then commits them. */
export function overlayStore(base) {
  const changes = new Map(); // path → text, or null when removed
  const removedDirs = new Set();
  let clock = 0;
  const hidden = (path) =>
    [...removedDirs].some((d) => path === d || path.startsWith(`${d}/`));
  const own = (path) => {
    const p = cleanPath(path);
    if (changes.has(p)) return { changed: true, text: changes.get(p) };
    return { changed: false, hidden: hidden(p) };
  };
  const store = {
    kind: "overlay",
    name: base.name,
    exists(path) {
      const p = cleanPath(path);
      const o = own(p);
      if (o.changed) return o.text !== null;
      if (o.hidden) return false;
      if (base.exists(p)) return true;
      return [...changes].some(([q, t]) => t !== null && q.startsWith(`${p}/`));
    },
    isFile(path) {
      const o = own(path);
      if (o.changed) return o.text !== null;
      return !o.hidden && base.isFile(path);
    },
    isDirectory(path) {
      const p = cleanPath(path);
      if (own(p).changed) return false;
      if (!hidden(p) && base.isDirectory(p)) return true;
      return [...changes].some(([q, t]) => t !== null && (p === "." || q.startsWith(`${p}/`)));
    },
    read(path) {
      const o = own(path);
      if (o.changed) {
        if (o.text === null) throw missing(path);
        return o.text;
      }
      if (o.hidden) throw missing(path);
      return base.read(path);
    },
    write(path, text) {
      changes.set(cleanPath(path), String(text));
      clock++;
    },
    remove(path) {
      const p = cleanPath(path);
      if (store.isDirectory(p)) {
        if (store.list(p).length) throw new StoreError(`${p} isn't empty.`);
        removedDirs.add(p);
      } else changes.set(p, null);
      clock++;
    },
    rename(from, to) {
      const a = cleanPath(from),
        b = cleanPath(to);
      if (store.isFile(a)) {
        store.write(b, store.read(a));
        changes.set(a, null);
        return;
      }
      if (!store.isDirectory(a)) throw missing(from);
      for (const p of walk(store, a)) {
        store.write(b + p.slice(a.length), store.read(p));
        changes.set(p, null);
      }
      removedDirs.add(a);
    },
    list(path) {
      const dir = cleanPath(path);
      const seen = new Map();
      if (!hidden(dir))
        for (const e of base.list(dir)) {
          const p = joinPath(dir, e.name);
          if (hidden(p)) continue;
          if (!e.directory && changes.get(p) === null) continue;
          seen.set(e.name, e.directory);
        }
      const prefix = dir === "." ? "" : `${dir}/`;
      for (const [p, text] of changes) {
        if (!p.startsWith(prefix)) continue;
        const rest = p.slice(prefix.length);
        const name = rest.split("/")[0];
        if (rest.includes("/")) {
          if (text !== null) seen.set(name, true);
        } else if (text === null) {
          if (seen.get(name) === false) seen.delete(name);
        } else seen.set(name, false);
      }
      // A base folder whose files were all removed is gone too.
      for (const [name, directory] of [...seen])
        if (directory && !store.exists(joinPath(dir, name))) seen.delete(name);
      return [...seen]
        .map(([name, directory]) => ({ name, directory }))
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    },
    stamp(path) {
      const o = own(path);
      if (o.changed) return o.text === null ? null : `staged:${clock}`;
      return o.hidden ? null : base.stamp(path);
    },
    modified(path) {
      const o = own(path);
      if (o.changed) return o.text === null ? null : new Date().toISOString();
      return o.hidden ? null : base.modified(path);
    },
    /** The staged files: path → text, or null for a removed file. */
    changes: () => new Map(changes),
    /** Write the staged changes to the base store. If one fails, the ones
     * already written are put back. */
    commit() {
      const before = new Map();
      try {
        for (const [path, text] of changes) {
          before.set(path, base.isFile(path) ? base.read(path) : null);
          if (text === null) base.remove(path);
          else base.write(path, text);
        }
      } catch (error) {
        for (const [path, text] of before) {
          try {
            if (text === null) base.remove(path);
            else base.write(path, text);
          } catch {
            // Best effort: the original error is what matters.
          }
        }
        throw error;
      }
      // Folders a move left empty are tidied away, deepest first.
      for (const dir of [...removedDirs].sort((a, b) => b.length - a.length))
        if (base.isDirectory(dir) && !walk(base, dir).length)
          removeEmpty(base, dir);
      changes.clear();
      removedDirs.clear();
    },
  };
  return store;
}

function removeEmpty(store, dir) {
  for (const e of store.list(dir))
    if (e.directory) removeEmpty(store, joinPath(dir, e.name));
  store.remove(dir);
}

/** The store for `root`: a store passes through; a path on disk gets its
 * disk store. */
export function storeOf(root) {
  if (root && typeof root === "object" && typeof root.read === "function")
    return root;
  if (typeof root === "string" || root instanceof URL)
    return fsStore(root instanceof URL ? root.pathname : root);
  throw new StoreError("Choose a workspace folder.");
}
