// Which business folder the onboarding commands work on, and where Workmap
// runs while onboarding.
//
// A business folder is named by its path: absolute, `~/…`, or relative to the
// folder the command was started from (npm's INIT_CWD). In a development
// checkout, a company ID registered in config/companies.json works too.
import { existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, resolve, sep } from "node:path";
import { singleFolder } from "./companies.mjs";

export const port =
  Number(process.env.WORKMAP_PORT || process.env.CONTROL_STATION_PORT) || 4747;
export const origin = `http://127.0.0.1:${port}`;
/** The address links back to Workmap use (WORKMAP_PUBLIC_ORIGIN on a remote host). */
export const publicOrigin = (
  process.env.WORKMAP_PUBLIC_ORIGIN ||
  process.env.CONTROL_STATION_PUBLIC_ORIGIN ||
  origin
).replace(/\/$/, "");

/** True when `arg` names a folder rather than a registered company ID. */
export function isFolderPath(arg) {
  return /[\\/]/.test(arg) || arg === "." || arg === "~" || isAbsolute(arg);
}

/** An absolute path for a folder argument. */
export function folderPath(arg, base = process.env.INIT_CWD || process.cwd()) {
  const expanded = arg === "~" ? homedir() : arg.replace(/^~(?=[\\/])/, homedir());
  return resolve(base, expanded);
}

/** The folder's root and company ID, from a path or a registered ID. */
export async function resolveFolder(arg) {
  if (typeof arg !== "string" || !arg.trim())
    throw Error("Name the business folder, for example ~/Documents/larkspur-ceramics.");
  if (isFolderPath(arg)) {
    const root = folderPath(arg);
    if (!existsSync(root) || !statSync(root).isDirectory())
      throw Error(`No Business.md folder at ${root}.`);
    const [[id, path]] = Object.entries(singleFolder(root));
    return { id, root: path.replace(new RegExp(`\\${sep}$`), "") };
  }
  const { companyRoot } = await import("./companies.mjs");
  return { id: arg, root: companyRoot(arg).replace(new RegExp(`\\${sep}$`), "") };
}
