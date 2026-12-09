import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { basename, join, resolve, sep } from "node:path";
import { parse } from "yaml";
import { configurationPath } from "./workspace-layout.mjs";
const registryURL = new URL("../config/companies.json", import.meta.url);
export function resolveCompanyRegistry(config, baseURL) {
  if (config?.schema_version !== 1 || !config.companies ||
      typeof config.companies !== "object" || Array.isArray(config.companies))
    throw new Error("Invalid company registry configuration.");
  return Object.freeze(Object.fromEntries(Object.entries(config.companies).map(([id, path]) => {
    if (!/^[a-z][a-z0-9-]{0,79}$/.test(id) ||
        typeof path !== "string" || !/^\.\.?\//.test(path) || path.includes("\\") || /[?#]/.test(path))
      throw new Error(`Invalid company registry entry: ${id}`);
    return [id, fileURLToPath(new URL(path, baseURL))];
  })));
}
// `npx workmap <folder>` opens one folder: WORKMAP_FOLDER names it, and it is
// the only company. Its ID comes from config.md, or the folder's name.
export function singleFolder(folder) {
  const root = resolve(folder) + sep;
  const id = folderId(root);
  return Object.freeze({ [id]: root });
}
function folderId(root) {
  const config = join(root, configurationPath(root));
  const meta = existsSync(config) ? frontmatter(readFileSync(config, "utf8")) : {};
  if (typeof meta.id === "string" && /^[a-z][a-z0-9-]{0,79}$/.test(meta.id)) return meta.id;
  const slug = basename(resolve(root)).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^[^a-z]+|-+$/g, "").slice(0, 80);
  return slug || "business";
}
const frontmatter = (raw) => {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const data = match ? parse(match[1]) : null;
  return data && typeof data === "object" ? data : {};
};
export const single = Boolean(process.env.WORKMAP_FOLDER);
// Otherwise paths are relative to the configuration file, never the cwd.
export const companyRoots = single
  ? singleFolder(process.env.WORKMAP_FOLDER)
  : resolveCompanyRegistry(JSON.parse(readFileSync(registryURL, "utf8")), registryURL);
export function companyRoot(id) {
  if (typeof id !== "string" || !Object.hasOwn(companyRoots, id))
    throw new Error("Choose a registered company.");
  return companyRoots[id];
}
// Registered workspaces not checked out on this machine (no manifest) are left
// out rather than failing the whole list; an invalid manifest still fails.
export function listCompanies() {
  // A single folder opens even without a config.md.
  if (single)
    return Object.entries(companyRoots).map(([id, root]) => {
      const config = join(root, configurationPath(root));
      const meta = existsSync(config) ? frontmatter(readFileSync(config, "utf8")) : {};
      return { id, name: typeof meta.title === "string" ? meta.title : basename(resolve(root)) };
    });
  return Object.entries(companyRoots).filter(([, root]) => existsSync(`${root}/${configurationPath(root)}`)).map(([id, root]) => {
    const raw = readFileSync(`${root}/${configurationPath(root)}`, "utf8");
    const meta = parse(raw.match(/^---\n([\s\S]*?)\n---/)[1]);
    if (meta.id !== id || typeof meta.title !== "string")
      throw new Error(`Invalid company manifest: ${id}`);
    return { id, name: meta.title };
  });
}
