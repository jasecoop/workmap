import { parse } from "yaml";
import { storeOf } from "./workspace-store.mjs";

// Logical names keep older installations readable while each workspace has one
// physical home for its records. config.md explicitly selects the layout.
export const folderLayoutPaths = {
  "company.md": "config.md",
  "business-map/groups": "processes/departments",
  "business-map/objects": "processes/objects",
  "business-map/properties": "processes/properties",
  "business-map/relationships": "processes/links",
  "business-map/actions": "processes/actions",
  "tools": "resources/tools",
  "_shared/agents": "resources/agents",
  "_shared/skills": "resources/skills",
};
// Workmap's own files in a folder: its saved layout, Mapping session,
// onboarding profile and derived map. They are written to .workmap/. A folder
// made before the rename keeps .control-station/: each file is read from there
// until Workmap writes it again, to .workmap/.
export const stateFolder = ".workmap";
export const legacyStateFolder = ".control-station";
/** Where Workmap writes one of its files, relative to the folder. */
export function statePath(path) {
  return `${stateFolder}/${path}`;
}
/** Where Workmap reads one of its files: .workmap/, else .control-station/. */
export function readableStatePath(root, path) {
  const store = storeOf(root);
  const current = statePath(path);
  if (store.exists(current)) return current;
  const legacy = `${legacyStateFolder}/${path}`;
  return store.exists(legacy) ? legacy : current;
}
/** True for a path inside either state folder's `sub` folder (for watchers). */
export function inStateFolder(path, sub) {
  const p = path.replaceAll("\\", "/");
  return [stateFolder, legacyStateFolder].some((f) => p.includes(`${f}/${sub}/`) || p.startsWith(`${f}/${sub}/`));
}
const cache = new WeakMap();
export function configurationPath(root) {
  return storeOf(root).exists("config.md") ? "config.md" : "company.md";
}
export function workspaceLayout(root) {
  const store = storeOf(root);
  const file = configurationPath(store);
  const stamp = store.stamp(file);
  if (stamp === null) return { version: 1, paths: {} };
  const key = `${file}:${stamp}`;
  if (cache.get(store)?.key === key) return cache.get(store).layout;
  const raw = store.read(file);
  const data = parse(raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "{}");
  const version = data?.layout_version ?? 1;
  if (![1, 2].includes(version)) throw new Error("Unsupported workspace layout version.");
  const paths = version === 2 ? { ...folderLayoutPaths } : {};
  if (file === "config.md") paths["company.md"] = "config.md";
  for (const [from, to] of Object.entries(paths)) {
    if (typeof to !== "string" || !to || [from, to].some(p => p.startsWith("/") || p.includes("\\") || p.split("/").some(part => !part || part === "." || part === "..")))
      throw new Error("Workspace paths must be relative folders inside this company.");
  }
  const layout = { version, paths };
  cache.set(store, { key, layout });
  return layout;
}
export function workspacePath(root, path) {
  path = path.replace(/^\.\//, "");
  for (const [from, to] of Object.entries(workspaceLayout(root).paths).sort((a, b) => b[0].length - a[0].length)) {
    if (path === from || path.startsWith(from + "/")) return to + path.slice(from.length);
  }
  return path;
}
export function resourceFolder(root, type = "tool") {
  return workspaceLayout(root).version === 2
    ? `resources/${type === "skill" ? "skills" : type === "asset" ? "assets" : "tools"}`
    : "tools";
}
