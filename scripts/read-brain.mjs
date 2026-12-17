// Build the map from a workspace's files. This works on any store (a folder
// on disk, memory, or a cloud workspace), so the local app and Workmap Cloud
// compile the same way. `compile-brain.mjs` adds the disk-only build step.
import { createHash } from "node:crypto";
import { compileDocuments } from "./brain-model.mjs";
import { readStepFiles } from "./step-files.mjs";
import { agentState, entrySources } from "./workspace-files.mjs";
import { readableStatePath, workspaceLayout, workspacePath } from "./workspace-layout.mjs";
import { storeOf, walk } from "./workspace-store.mjs";

const instructionFiles = ["CONTEXT.md", "README.md", "AGENTS.md", "_index.md"];

export function readWorkspace(root) {
  const store = storeOf(root);
  const modern = workspaceLayout(store).version === 2;
  const collect = (folder) => (store.isDirectory(folder) ? walk(store, folder) : []);
  const resources = modern
    ? ["tools", "skills", "assets"].flatMap((type) => {
        const dir = `resources/${type}`;
        return store
          .list(dir)
          .filter((e) => !e.directory && e.name.endsWith(".md") && !instructionFiles.includes(e.name))
          .map((e) => `${dir}/${e.name}`);
      })
    : collect("tools");
  const sourceFiles = [
    ...(store.isFile("overview.md") ? ["overview.md"] : []),
    ...(modern ? [] : collect("business-map")),
    ...["processes", "people", workspacePath(store, "_shared/agents/profiles"), "intelligence/sources"].flatMap(collect),
    ...resources,
  ]
    .sort()
    .filter((file) => file.endsWith(".md"))
    .map((source) => ({ source, raw: store.read(source) }));
  // The saved layout is optional: without it the map is laid out on a grid.
  const viewPath = readableStatePath(store, "views/business-map.json");
  const viewRaw = store.isFile(viewPath) ? store.read(viewPath) : '{"groups":{},"objects":{}}';
  const brain = compileDocuments(sourceFiles, JSON.parse(viewRaw));
  const documents = brain.documents;
  const revision = createHash("sha256")
    .update(
      documents.map((d) => d.source + "\n" + d.raw).join("\n") +
        "\n" +
        viewRaw +
        "\n" +
        entrySources(store)
          .map((d) => d.path + "\n" + d.raw)
          .join("\n"),
    )
    .digest("hex");
  brain.revision = revision;
  brain.layoutVersion = modern ? 2 : 1;
  brain.agent = agentState(store, brain);
  // Each step's instructions file, read fresh (never copied into the process).
  brain.stepFiles = readStepFiles(store, brain.processes);
  return brain;
}
