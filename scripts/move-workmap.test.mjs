import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDocument } from "yaml";
import { readBrain } from "./compile-brain.mjs";
import { moveWorkmap } from "./move-workmap.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";
import { homeOf, usedIn, workMapTree } from "../src/features/processes/work-map-tree.mjs";

// The example folder, plus a second Workmap that links back to the first.
function folder(t) {
  const root = mkdtempSync(join(tmpdir(), "workmap-move-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL("../content/footwear-example/", import.meta.url), root, {
    recursive: true,
    filter: withoutLocalState,
  });
  const [, front] = readFileSync(join(root, "processes/returns/process.md"), "utf8").split(/^---$/m);
  const doc = parseDocument(front);
  doc.set("id", "exchanges");
  doc.set("title", "Exchanges");
  doc.set("steps", ["exchanges.close-case"]);
  doc.set("transitions", []);
  doc.set("entry", "exchanges.close-case");
  for (const key of ["outputs", "inputs"]) if (doc.has(key)) doc.set(key, []);
  doc.set("sipoc", { suppliers: [], inputs: [], outputs: [], customers: [] });
  const raw = `---\n${doc.toString()}---\n# Exchanges\n`;
  mkdirSync(join(root, "processes/exchanges/steps"), { recursive: true });
  writeFileSync(
    join(root, "processes/exchanges/steps/close-case.md"),
    (() => {
      const [, stepFront, stepBody] = readFileSync(join(root, "processes/returns/steps/close-case.md"), "utf8").split(/^---$/m);
      const step = parseDocument(stepFront);
      step.set("id", "exchanges.close-case");
      for (const key of ["inputs", "outputs", "evidence"]) step.set(key, []);
      return `---\n${step.toString()}---${stepBody}`;
    })(),
  );
  writeFileSync(
    join(root, "processes/exchanges/process.md"),
    `${raw.trimEnd()}\n\nSee [Returns](../returns/process.md).\n`,
  );
  return root;
}

test("dragging a Workmap under another moves its folder there, and back", (t) => {
  const root = folder(t);
  const first = moveWorkmap(
    { id: "exchanges", to: { process: "returns" }, revision: readBrain(root).revision },
    root,
  );
  assert.deepEqual([first.moved, first.from, first.to], [true, "processes/exchanges", "processes/returns/exchanges"]);
  assert.ok(existsSync(join(root, "processes/returns/exchanges/process.md")));
  assert.ok(!existsSync(join(root, "processes/exchanges")));
  assert.ok(existsSync(join(root, "processes/returns/exchanges/steps/close-case.md")));
  // Its links still point at the same files.
  assert.match(readFileSync(join(root, "processes/returns/exchanges/process.md"), "utf8"), /\[Returns\]\(\.\.\/process\.md\)/);
  // The tree lists it under its new home.
  const brain = readBrain(root);
  assert.equal(brain.revision, first.revision);
  const exchanges = brain.processes.find((p) => p.id === "exchanges");
  assert.deepEqual(homeOf(exchanges, brain.processes), { process: "returns", container: null });
  const tree = workMapTree(brain.processes);
  assert.deepEqual(tree.map((n) => n.key), ["returns"]);
  assert.ok(tree[0].children.some((c) => c.key === "exchanges"));
  // Back to the top level.
  const back = moveWorkmap({ id: "exchanges", to: null }, root);
  assert.equal(back.to, "processes/exchanges");
  assert.match(readFileSync(join(root, "processes/exchanges/process.md"), "utf8"), /\(\.\.\/returns\/process\.md\)/);
});

test("a move that can't work changes nothing", (t) => {
  const root = folder(t);
  moveWorkmap({ id: "exchanges", to: { process: "returns" } }, root);
  assert.throws(() => moveWorkmap({ id: "returns", to: { process: "exchanges" } }, root), /inside itself/);
  assert.throws(() => moveWorkmap({ id: "returns", to: { process: "returns" } }, root), /inside itself/);
  assert.throws(() => moveWorkmap({ id: "exchanges", to: { process: "returns", container: "nope" } }, root), /no sub-process/);
  assert.throws(() => moveWorkmap({ id: "exchanges", to: null, revision: "stale" }, root), (e) => e.status === 409);
  mkdirSync(join(root, "processes/elsewhere/exchanges"), { recursive: true });
  writeFileSync(join(root, "processes/elsewhere/exchanges/notes.md"), "x");
  assert.ok(existsSync(join(root, "processes/returns/exchanges/process.md")));
});

test("a folder named after a sub-process puts a Workmap under it; usedIn lists its places", () => {
  const P = (id, source, containers = []) => ({ id, title: id, source, lifecycle: { containers } });
  const a = P("a", "processes/a/process.md", [
    { id: "root", parent: null, transitions: [] },
    { id: "sub", title: "Sub", parent: "root", transitions: [], references: [{ id: "r1", process: "c" }] },
  ]);
  const b = P("b", "processes/b/process.md", [{ id: "root", parent: null, transitions: [], references: [{ id: "r2", process: "c" }] }]);
  const c = P("c", "processes/a/sub/c/process.md");
  assert.deepEqual(homeOf(c, [a, b, c]), { process: "a", container: "sub" });
  assert.equal(homeOf(b, [a, b, c]), null);
  const tree = workMapTree([a, b, c]);
  assert.deepEqual(tree.map((n) => n.key), ["a", "b"]);
  assert.deepEqual(tree[0].children.find((n) => n.key === "a/sub").children.map((n) => n.key), ["c"]);
  assert.deepEqual(usedIn("c", [a, b, c]).map((p) => p.title), ["Sub", "b"]);
});
