import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readWorkspace } from "./read-brain.mjs";

export const sourceRoot = fileURLToPath(
  new URL("../content/footwear-example/", import.meta.url),
);
const outputPath = fileURLToPath(
  new URL("../src/generated/brain.json", import.meta.url),
);
/** The map for a workspace: a folder path or a store (see read-brain.mjs). */
export function readBrain(root = sourceRoot) {
  return readWorkspace(root);
}
export function compileBrain(root = sourceRoot, output = outputPath) {
  const brain = readBrain(root);
  const json = JSON.stringify(brain, null, 2) + "\n";
  if (!existsSync(output) || readFileSync(output, "utf8") !== json) {
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output + ".tmp", json);
    renameSync(output + ".tmp", output);
  }
  const indexPath = join(dirname(output), "agent-index.json");
  const indexJson =
    JSON.stringify(
      { revision: brain.revision, entries: brain.index },
      null,
      2,
    ) + "\n";
  if (!existsSync(indexPath) || readFileSync(indexPath, "utf8") !== indexJson) {
    writeFileSync(indexPath + ".tmp", indexJson);
    renameSync(indexPath + ".tmp", indexPath);
  }
  return brain;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const brain = compileBrain();
  console.log(
    `Compiled ${brain.index.length} Markdown definitions · ${brain.revision.slice(0, 12)}`,
  );
}
