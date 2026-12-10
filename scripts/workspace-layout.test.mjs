import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, realpathSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { parse, stringify } from "yaml";
import { sourceRoot, readBrain, compileBrain } from "./compile-brain.mjs";
import { folderLayoutPaths, workspacePath } from "./workspace-layout.mjs";
import { saveDefinition } from "./write-brain.mjs";
import { setupAgent } from "./setup-agent.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";

function fixture(t) {
  const base = mkdtempSync(join(realpathSync(tmpdir()), "station-layout-")), root = join(base, "company");
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const before = readBrain(root);
  for (const [from, to] of Object.entries(folderLayoutPaths)) {
    if (!existsSync(join(root, from))) continue;
    mkdirSync(dirname(join(root, to)), { recursive: true });
    renameSync(join(root, from), join(root, to));
  }
  const config = join(root, "config.md");
  writeFileSync(config, readFileSync(config, "utf8").replace(/^---\n/, "---\nlayout_version: 2\n"));
  setupAgent("example", () => root);
  return { base, root, before };
}

test("folder layout preserves definition IDs and real record paths", t => {
  const { root, before } = fixture(t);
  const after = compileBrain(root, join(root, ".workmap/generated/brain.json"));
  assert.deepEqual(after.index.filter(d => d.kind !== "agent").map(d => d.id).sort(), before.index.filter(d => d.kind !== "agent").map(d => d.id).sort());
  assert.equal(after.layoutVersion, 2);
  assert.ok(after.index.filter(d => d.kind === "relationship").every(d => d.path.startsWith("processes/links/")));
  assert.ok(!existsSync(join(root, "company.md")));
  assert.equal(workspacePath(root, "business-map/groups/example.md"), "processes/departments/example.md");
});

test("new skills and assets save to their shelf; reclassification preserves IDs and process references", t => {
  const { root } = fixture(t);
  saveDefinition({ revision: readBrain(root).revision, mode: "create", kind: "tool", id: "layout-skill", fields: { title: "Layout skill", summary: "A reusable method", body: "[Instructions](../skills/instructions/SKILL.md)", resource_type: "skill", url: "" } }, root);
  assert.ok(existsSync(join(root, "resources/skills/layout-skill.md")));
  saveDefinition({ revision: readBrain(root).revision, mode: "edit", kind: "tool", id: "layout-skill", fields: { resource_type: "asset" } }, root);
  assert.ok(existsSync(join(root, "resources/assets/layout-skill.md")));
  assert.ok(!existsSync(join(root, "resources/skills/layout-skill.md")));
  assert.equal(readBrain(root).tools.find(t => t.id === "layout-skill").resourceType, "asset");
  assert.ok(!existsSync(join(root, "tools")));
});

test("new object and agent edits use the new homes", t => {
  const { root } = fixture(t);
  const brain = readBrain(root);
  saveDefinition({ revision: brain.revision, mode: "create", kind: "object", id: "layout-object", fields: { title: "Layout object", summary: "An example concept", group: brain.groups[0].id, properties: [{ id: "id", title: "ID", type: "text", description: "Unique ID", required: true, primary_key: true }], body: "Test" } }, root);
  assert.ok(existsSync(join(root, "processes/objects/layout-object.md")));
});

test("a folder without a saved layout opens on a grid, keeping saved positions", (t) => {
  const { root } = fixture(t);
  const saved = JSON.parse(readFileSync(join(root, ".workmap/views/business-map.json"), "utf8"));
  rmSync(join(root, ".workmap/views/business-map.json"));
  const brain = readBrain(root);
  assert.ok(brain.objects.length > 0);
  assert.ok(brain.objects.every(o => Number.isFinite(o.position.x) && Number.isFinite(o.position.y)));
  assert.ok(brain.groups.every(g => g.width > 0 && g.height > 0));
  const [first] = Object.keys(saved.objects);
  writeFileSync(join(root, ".workmap/views/business-map.json"), JSON.stringify({ groups: {}, objects: { [first]: saved.objects[first] } }));
  assert.deepEqual(readBrain(root).objects.find(o => o.id === first).position, saved.objects[first]);
});

test("a folder made before the rename keeps working from .control-station/", async (t) => {
  const { readProfile, updateProfile } = await import("./onboarding-profile.mjs");
  const { readableStatePath, statePath } = await import("./workspace-layout.mjs");
  const root = mkdtempSync(join(tmpdir(), "wm-legacy-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL("../_templates/company-agent/", import.meta.url), root, { recursive: true });
  mkdirSync(join(root, ".control-station/onboarding"), { recursive: true });
  mkdirSync(join(root, ".control-station/views"), { recursive: true });
  writeFileSync(join(root, ".control-station/onboarding/profile.json"), JSON.stringify({ version: 1, status: "collecting", name: "Old" }));
  writeFileSync(join(root, ".control-station/views/business-map.json"), JSON.stringify({ groups: {}, objects: {} }));
  // Read from the old folder…
  assert.equal(readableStatePath(root, "views/business-map.json"), ".control-station/views/business-map.json");
  assert.equal(readProfile(root).name, "Old");
  readBrain(root);
  // …written to the new one, which is then read first.
  updateProfile(root, { status: "in-workmap" });
  assert.ok(existsSync(join(root, statePath("onboarding/profile.json"))));
  assert.equal(readProfile(root).status, "in-workmap");
  assert.equal(readProfile(root).name, "Old");
  // A new folder only ever has .workmap/.
  assert.equal(readableStatePath(join(root, "nowhere"), "views/business-map.json"), ".workmap/views/business-map.json");
});
