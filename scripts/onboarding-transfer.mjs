// Move a Business.md workspace built in one place (for example an AI agent's
// cloud workspace) to the person's own computer, where Workmap can
// open it in their browser.
//
//   npm run -s onboard:export -- <folder> [out.tar.gz]          # where it was built
//   npm run -s onboard:import -- <file.tar.gz> --folder=<folder>  # on their computer
//
// Import unpacks the workspace at --folder (which must not exist yet), or,
// without it in a development checkout, beside this application folder and
// registers it. Prints its company ID. Uses the system `tar` (macOS, Linux, Windows 10+).
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse } from "yaml";
import { readBrain } from "./compile-brain.mjs";
import { registerCompany } from "./onboarding-setup.mjs";
import { setupAgent } from "./setup-agent.mjs";
import { configurationPath } from "./workspace-layout.mjs";
import { folderPath, resolveFolder } from "./onboarding-folder.mjs";

const app = resolve(fileURLToPath(new URL("..", import.meta.url)));
const idPattern = /^[a-z][a-z0-9-]{0,79}$/;

function identity(root) {
  const file = join(root, configurationPath(root));
  if (!existsSync(file)) throw Error("This isn't a Business.md workspace.");
  const raw = readFileSync(file, "utf8");
  const meta = parse(raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "");
  if (!idPattern.test(meta?.id ?? "")) throw Error("This isn't a Business.md workspace.");
  return { id: meta.id, title: String(meta.title ?? meta.id) };
}

export function exportCompany(root, out) {
  const { id } = identity(root);
  const file = resolve(out ?? `${id}.tar.gz`);
  execFileSync("tar", [
    "-czf",
    file,
    "--exclude",
    `${basename(root)}/.workmap/generated`,
    "--exclude",
    `${basename(root)}/.control-station/generated`,
    "-C",
    dirname(root),
    basename(root),
  ]);
  return { id, file };
}

export function importCompany(
  archive,
  { appRoot = app, parent = dirname(appRoot), folder, registry = join(appRoot, "config/companies.json") } = {},
) {
  const target = folder ? folderPath(folder) : null;
  if (target) {
    if (existsSync(target)) throw Error(`There's already a folder at ${target}. Remove it first to replace it.`);
    parent = dirname(target);
    mkdirSync(parent, { recursive: true });
  }
  if (!existsSync(archive)) throw Error(`Can't find ${archive}.`);
  // Unpack beside the destination so the final move stays on one disk.
  const stage = mkdtempSync(join(parent, ".cs-import-"));
  try {
    execFileSync("tar", ["-xzf", resolve(archive), "-C", stage]);
    const folders = readdirSync(stage).filter((f) => statSync(join(stage, f)).isDirectory());
    if (folders.length !== 1) throw Error("This file doesn't contain one Business.md workspace.");
    const unpacked = join(stage, folders[0]);
    const { id, title } = identity(unpacked);
    const root = target ?? join(parent, id);
    if (!target) {
      const config = JSON.parse(readFileSync(registry, "utf8"));
      if (existsSync(root) || Object.hasOwn(config.companies, id))
        throw Error(`A workspace called "${id}" is already here (${root}). Remove it first to replace it.`);
    }
    renameSync(unpacked, root);
    setupAgent(id, () => root);
    if (!target) registerCompany(registry, id, root);
    readBrain(root); // fails loudly if the workspace doesn't compile here
    return { id, title, root };
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const flags = process.argv.slice(2).filter((a) => a.startsWith("--folder="));
  const [command, arg, out] = process.argv.slice(2).filter((a) => !a.startsWith("--folder="));
  const folder = flags[0]?.slice("--folder=".length);
  try {
    if (command === "export") {
      const { root } = await resolveFolder(arg);
      console.log(exportCompany(root, out && folderPath(out)).file);
    } else if (command === "import") {
      const { id, title, root } = importCompany(folderPath(arg), { folder });
      console.log(`Added "${title}" at ${root}.`);
      console.log(id);
    } else throw Error("Usage: onboarding-transfer.mjs export <folder> [out] | import <file> --folder=<folder>");
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
