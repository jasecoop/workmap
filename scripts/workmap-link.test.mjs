import assert from "node:assert/strict";
import test from "node:test";
import { readWorkspace } from "./read-brain.mjs";
import { saveDefinition } from "./save-definition.mjs";
import { sourceRoot } from "./compile-brain.mjs";
import { linkSnapshot } from "./workmap-link.mjs";
import { fsStore, memoryStore, walk } from "./workspace-store.mjs";

function example() {
  const disk = fsStore(sourceRoot);
  return memoryStore(Object.fromEntries(walk(disk).map((p) => [p, disk.read(p)])));
}

test("a link shows its Workmap and what it references, and nothing else", () => {
  const store = example();
  let brain = readWorkspace(store);
  // An unrelated Workmap, a nested one, and a person only the other uses.
  const save = (fields, id) => {
    saveDefinition({ revision: readWorkspace(store).revision, mode: "create", kind: "process", id, fields }, store);
  };
  save({ title: "Payroll", summary: "Pay people." }, "payroll");
  brain = readWorkspace(store);
  const snap = linkSnapshot(brain, "returns", { title: "Returns, shared" });
  assert.deepEqual(snap.processes.map((p) => p.id), ["returns"]);
  assert.ok(!JSON.stringify(snap).includes("Payroll"));
  assert.equal(snap.agent.name, "Returns, shared");
  assert.equal(snap.agent.company, "link");
  assert.deepEqual(snap.link, { workmap: "returns", title: "Returns, shared" });
  assert.equal(snap.overview, null);
  assert.deepEqual(snap.intelligence.sources, []);
  // Everything it keeps is mentioned by the Workmap or its objects.
  const mentioned = JSON.stringify(snap.processes) + JSON.stringify(snap.objects);
  for (const o of snap.objects) assert.ok(mentioned.includes(o.id));
  for (const d of snap.documents) assert.ok(mentioned.includes(d.id) || snap.properties.some((p) => p.id === d.id) || snap.relationships.some((r) => r.id === d.id), d.id);
  assert.ok(snap.documents.every((d) => d.id !== "payroll"));
  assert.ok(snap.index.length < brain.index.length);
  assert.throws(() => linkSnapshot(brain, "nope"), (e) => e.status === 404);
});

test("a link includes the Workmaps in its folder", () => {
  const store = example();
  const brain0 = readWorkspace(store);
  saveDefinition({ revision: brain0.revision, mode: "create", kind: "process", id: "intake", fields: { title: "Intake", summary: "x" } }, store);
  store.rename("processes/intake", "processes/returns/intake");
  const snap = linkSnapshot(readWorkspace(store), "returns");
  assert.deepEqual(snap.processes.map((p) => p.id).sort(), ["intake", "returns"]);
});
