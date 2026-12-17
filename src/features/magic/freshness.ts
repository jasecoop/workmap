// Notices what changed in the company's files since this browser last
// looked, so the interface can mark it. Cosmetic only: it reads the loaded
// snapshot and keeps a small fingerprint in local storage. Nothing here
// writes company data or changes how a page behaves.
import brain, { companyId, scopedKey } from "@/lib/brain";

export type Change = "added" | "changed";
type Prints = Record<string, string>;
type Stored = { revision: string; prints: Prints };

const PRINTS = "workmap.magic.prints.v1";
const SAVED = "workmap.magic.saved";

const storage = {
  get(area: Storage | undefined, key: string) {
    try {
      return area?.getItem(scopedKey(key)) ?? null;
    } catch {
      return null;
    }
  },
  set(area: Storage | undefined, key: string, value: string | null) {
    try {
      if (value === null) area?.removeItem(scopedKey(key));
      else area?.setItem(scopedKey(key), value);
    } catch {
      /* Magic is optional; storage may be unavailable. */
    }
  },
};
export const local = {
  get: (key: string) => storage.get(globalThis.localStorage, key),
  set: (key: string, value: string | null) =>
    storage.set(globalThis.localStorage, key, value),
};
export const session = {
  get: (key: string) => storage.get(globalThis.sessionStorage, key),
  set: (key: string, value: string | null) =>
    storage.set(globalThis.sessionStorage, key, value),
};

// FNV-1a: short, stable and fast enough for a few hundred records.
function hash(value: unknown) {
  const text = JSON.stringify(value, (key, item) =>
    key === "position" || key === "handles" ? undefined : item,
  );
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
const filled = (items: unknown[] | string | null | undefined) =>
  items && items.length ? hash(items) : "";

// Keys mirror the node ids the canvases use, so a change can be found again.
export const nodeKey = (process: string, container: string, node: string) =>
  `node:${process}/${container}/${node}`;

function fingerprint(): Prints {
  const prints: Prints = {};
  for (const p of brain.processes) {
    prints[`process:${p.id}`] = hash([p.title, p.summary, p.group, p.owner]);
    for (const c of p.lifecycle?.containers ?? []) {
      for (const s of c.states)
        prints[nodeKey(p.id, c.id, `state:${s.value}`)] = hash(s);
      for (const t of c.transitions)
        prints[nodeKey(p.id, c.id, `transition:${t.id}`)] = hash(t);
      for (const r of c.references ?? [])
        prints[nodeKey(p.id, c.id, `reference:${r.id}`)] = hash(r.process);
      for (const s of c.starts ?? [])
        prints[nodeKey(p.id, c.id, `start:${s.id}`)] = hash(s);
      if (c.parent)
        prints[nodeKey(p.id, c.parent, `container:${c.id}`)] = hash([
          c.title,
          c.object,
          c.notes,
        ]);
    }
  }
  for (const o of brain.objects) {
    const doc = brain.documents.find(
      (d) => d.kind === "object" && d.id === o.id,
    );
    prints[`object:${o.id}`] = hash([o.name, o.description, o.group]);
    const owner = doc as
      { business_owner?: unknown; owner?: unknown } | undefined;
    prints[`object:${o.id}:owner`] = filled(
      String(owner?.business_owner ?? owner?.owner ?? ""),
    );
    prints[`object:${o.id}:properties`] = filled(o.properties);
    prints[`object:${o.id}:connections`] = filled(
      brain.relationships.filter((r) => r.from === o.id || r.to === o.id),
    );
    prints[`object:${o.id}:actions`] = filled(
      brain.actions.filter((a) => a.object === o.id),
    );
  }
  for (const t of brain.tools)
    prints[`tool:${t.id}`] = hash([t.title, t.summary]);
  for (const p of brain.people)
    prints[`person:${p.id}`] = hash([p.title, p.role, p.group]);
  return prints;
}

export type Freshness = {
  changes: Map<string, Change>;
  removed: string[];
  // Section keys that were empty last time and have content now.
  filledIn: Set<string>;
  // The files this browser saved just before the reload, if any.
  saved: string[] | null;
};

let result: Freshness | null = null;
export function freshness(): Freshness {
  if (result) return result;
  result = {
    changes: new Map(),
    removed: [],
    filledIn: new Set(),
    saved: null,
  };
  const current = fingerprint();
  const previous = ((): Stored | null => {
    try {
      return JSON.parse(local.get(PRINTS) ?? "null");
    } catch {
      return null;
    }
  })();
  if (previous?.prints && previous.revision !== brain.revision) {
    for (const [key, value] of Object.entries(current)) {
      const before = previous.prints[key];
      if (before === undefined) {
        if (value) result.changes.set(key, "added");
      } else if (before !== value) {
        result.changes.set(key, "changed");
        if (before === "" && value) result.filledIn.add(key);
      }
    }
    for (const key of Object.keys(previous.prints))
      if (!(key in current) && previous.prints[key]) result.removed.push(key);
  }
  local.set(
    PRINTS,
    JSON.stringify({ revision: brain.revision, prints: current }),
  );
  try {
    const saved = JSON.parse(session.get(SAVED) ?? "null");
    if (saved && Date.now() - saved.at < 5_000 && Array.isArray(saved.files))
      result.saved = saved.files;
  } catch {
    /* No recent save to announce. */
  }
  session.set(SAVED, null);
  return result;
}

export const changeOf = (key: string) => freshness().changes.get(key);
export const wasFilledIn = (key: string) => freshness().filledIn.has(key);
export const anyChangeWithin = (prefix: string) => {
  for (const key of freshness().changes.keys())
    if (key.startsWith(prefix)) return true;
  return false;
};

const processTitle = (id: string) =>
  (brain.processes.find((p) => p.id === id)?.title ?? id).replace(
    /\[\[[^|\]]*\|?([^\]]*)\]\]/g,
    "$1",
  );
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const kinds: Record<string, string> = {
  transition: "step",
  state: "state",
  container: "sub-process",
  reference: "linked Workmap",
  start: "start",
};
const nodeKind = (key: string) =>
  kinds[key.match(/\/([a-z]+):[^/]*$/)?.[1] ?? ""] ?? "card";

// A few plain lines: "Returns: 2 steps added, 1 changed".
export function summarise(fresh = freshness(), limit = 3) {
  type Row = { added: Map<string, number>; changed: number; removed: number };
  const byProcess = new Map<string, Row>();
  const row = (id: string) => {
    const found = byProcess.get(id) ?? {
      added: new Map<string, number>(),
      changed: 0,
      removed: 0,
    };
    byProcess.set(id, found);
    return found;
  };
  const objectsChanged = new Set<string>();
  for (const [key, change] of fresh.changes) {
    const node = key.match(/^node:([^/]+)\//);
    if (node) {
      const r = row(node[1]);
      if (change === "added") {
        const kind = nodeKind(key);
        r.added.set(kind, (r.added.get(kind) ?? 0) + 1);
      } else r.changed++;
    }
    const object = key.match(/^object:([^:]+)/);
    if (object) objectsChanged.add(object[1]);
  }
  for (const key of fresh.removed) {
    const node = key.match(/^node:([^/]+)\//);
    if (node && brain.processes.some((p) => p.id === node[1]))
      row(node[1]).removed++;
  }
  const lines = [...byProcess].map(([id, r]) => {
    const parts = [
      ...[...r.added].map(([kind, n]) => `${plural(n, kind)} added`),
      r.changed && `${r.changed} changed`,
      r.removed && `${r.removed} removed`,
    ].filter(Boolean);
    return `${processTitle(id)}: ${parts.join(", ")}`;
  });
  if (objectsChanged.size)
    lines.push(
      objectsChanged.size === 1
        ? `${brain.objects.find((o) => objectsChanged.has(o.id))?.name ?? "An object"} was updated`
        : `${plural(objectsChanged.size, "object")} updated`,
    );
  return {
    lines: lines.slice(0, limit),
    more: Math.max(0, lines.length - limit),
    total: lines.length,
  };
}

// Watch this page's own saves so the next load can say where they went. The
// response is read from a clone; the caller's request is untouched.
let watching = false;
export function watchSaves() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await original(input, init);
    try {
      const url = new URL(
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url,
        window.location.href,
      );
      const method = (
        init?.method ?? (input instanceof Request ? input.method : "GET")
      ).toUpperCase();
      if (
        response.ok &&
        method === "POST" &&
        url.pathname === "/api/brain/save"
      ) {
        const body = await response
          .clone()
          .json()
          .catch(() => null);
        const files: string[] = Array.isArray(body?.files) ? body.files : [];
        if (files.length) {
          session.set(
            SAVED,
            JSON.stringify({ at: Date.now(), files, companyId }),
          );
          window.dispatchEvent(
            new CustomEvent("workmap:saved", { detail: files }),
          );
        }
      }
    } catch {
      /* Never let the magic layer affect a request. */
    }
    return response;
  };
}

// Class names for a card whose record changed since the last look.
export const freshClass = (key: string) => {
  const change = changeOf(key);
  return change ? `magic-fresh magic-fresh-${change}` : "";
};

// A Workmap card is fresh when the process or anything on its map changed.
export const processFreshClass = (id: string) =>
  changeOf(`process:${id}`) || anyChangeWithin(`node:${id}/`)
    ? "magic-fresh magic-fresh-changed"
    : "";
