// The same contract for every store: a folder on disk, memory, and staged
// changes on top of either. The cloud store (ADR 0004) runs this suite too.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readBrain, sourceRoot } from "./compile-brain.mjs";
import { readWorkspace } from "./read-brain.mjs";
import { saveDefinition } from "./save-definition.mjs";
import { moveWorkmap } from "./move-workmap.mjs";
import {
  cleanPath,
  fsStore,
  memoryStore,
  overlayStore,
  walk,
} from "./workspace-store.mjs";
import { storeContract } from "./store-contract.mjs";

const kinds = {
  disk(t) {
    const root = mkdtempSync(join(tmpdir(), "workmap-store-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    return fsStore(root);
  },
  memory: () => memoryStore(),
  "overlay on memory": () => overlayStore(memoryStore()),
  "overlay on disk": (t) => overlayStore(kinds.disk(t)),
};

for (const [name, make] of Object.entries(kinds)) storeContract(name, make);

test("paths are tidied and can't escape", () => {
  assert.equal(cleanPath("a\\b/./c/"), "a/b/c");
  assert.equal(cleanPath(""), ".");
  assert.equal(cleanPath("a/../b"), "b");
  assert.throws(() => cleanPath(".."));
});

test("staged changes stay out of the base store until commit", () => {
  const base = memoryStore({ "a.md": "1", "f/b.md": "2" });
  const stage = overlayStore(base);
  stage.write("a.md", "changed");
  stage.remove("f/b.md");
  stage.write("new/c.md", "3");
  assert.equal(base.read("a.md"), "1");
  assert.deepEqual(walk(stage), ["a.md", "new/c.md"]);
  stage.commit();
  assert.deepEqual(base.files(), { "a.md": "changed", "new/c.md": "3" });
});

test("the disk store reads through a symlink but never writes through one", (t) => {
  const root = mkdtempSync(join(tmpdir(), "workmap-store-link-"));
  const outside = mkdtempSync(join(tmpdir(), "workmap-store-out-"));
  t.after(() => [root, outside].forEach((d) => rmSync(d, { recursive: true, force: true })));
  writeFileSync(join(outside, "shared.md"), "shared");
  symlinkSync(join(outside, "shared.md"), join(root, "linked.md"));
  const store = fsStore(root);
  assert.equal(store.read("linked.md"), "shared");
  assert.throws(() => store.write("linked.md", "no"), /Symlink/);
});

// Every file of the bundled example, in memory.
function exampleInMemory() {
  const disk = fsStore(sourceRoot);
  return memoryStore(
    Object.fromEntries(walk(disk).map((p) => [p, disk.read(p)])),
    { name: disk.name },
  );
}

test("the map compiles the same from disk and from memory", () => {
  assert.deepEqual(readWorkspace(exampleInMemory()), readBrain(sourceRoot));
});

test("saving and moving work on a store with no folder on disk", () => {
  const store = exampleInMemory();
  const brain = readWorkspace(store);
  const saved = saveDefinition(
    { revision: brain.revision, mode: "create", kind: "process", id: "intake", fields: { title: "Intake", summary: "New work comes in." } },
    store,
  );
  assert.deepEqual(saved.files, ["processes/intake/process.md"]);
  const after = readWorkspace(store);
  assert.equal(after.revision, saved.revision);
  assert.ok(after.processes.some((p) => p.id === "intake"));
  // A stale save is refused, and nothing is written.
  assert.throws(
    () => saveDefinition({ revision: brain.revision, mode: "create", kind: "process", id: "other", fields: { title: "Other", summary: "Other work." } }, store),
    (e) => e.status === 409,
  );
  assert.equal(store.exists("processes/other/process.md"), false);
  const moved = moveWorkmap({ id: "intake", to: { process: "returns" } }, store);
  assert.equal(moved.to, "processes/returns/intake");
  assert.ok(store.isFile("processes/returns/intake/process.md"));
  assert.equal(store.exists("processes/intake/process.md"), false);
});
