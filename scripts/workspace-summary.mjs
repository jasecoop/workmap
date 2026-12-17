// A workspace's name, one-line description and when each Workmap last
// changed. Works on any store; the local workspace home adds its folder path.
import { parse } from "yaml";
import { configurationPath } from "./workspace-layout.mjs";
import { joinPath, storeOf } from "./workspace-store.mjs";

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

export function workspaceSummary(root) {
  const store = storeOf(root);
  const config = configurationPath(store);
  const [meta, body] = store.isFile(config) ? splitFrontmatter(store.read(config)) : [{}, ""];
  const updated = {};
  for (const entry of store.list("processes")) {
    if (!entry.directory) continue;
    const file = joinPath("processes", entry.name, "process.md");
    if (store.isFile(file)) updated[file] = store.modified(file);
  }
  const name = typeof meta.title === "string" ? meta.title : store.name;
  return { name, description: describe(meta, body), updated };
}
