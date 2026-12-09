import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { companyRoot } from "./companies.mjs";
import { listFiles, safeFile } from "./workspace-files.mjs";
import { folderLayoutPaths, workspaceLayout } from "./workspace-layout.mjs";
const starter = fileURLToPath(
  new URL("../_templates/company-agent/", import.meta.url),
);
export function setupAgent(company, resolveRoot = companyRoot) {
  const root = resolveRoot(company);
  const modern = workspaceLayout(root).version === 2;
  for (const path of listFiles(starter, ".")) {
    // Identity is supplied by the installation, never copied from an example.
    if (path.replace(/^\.\//, "") === "config.md") continue;
    let target = path.replace(/^\.\//, "");
    let raw = readFileSync(safeFile(starter, path), "utf8");
    if (!modern) {
      if (target.endsWith(".gitkeep")) continue;
      for (const [legacy, current] of Object.entries(folderLayoutPaths)) {
        if (target === current || target.startsWith(current + "/")) target = legacy + target.slice(current.length);
        raw = raw.replaceAll(current, legacy);
      }
      if (target.startsWith("_shared/agents/profiles/")) raw = raw.replaceAll("../../../_shared/agent-policy.md", "../../agent-policy.md");
    }
    const file = safeFile(root, target);
    if (existsSync(file)) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, raw, { flag: "wx" });
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [flag, company] = process.argv.slice(2);
  if (flag !== "--company")
    throw new Error("Specify --company <registered-company-id>.");
  setupAgent(company);
}
