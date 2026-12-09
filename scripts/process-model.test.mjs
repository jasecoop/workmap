import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readBrain, sourceRoot } from "./compile-brain.mjs";
import { saveDefinition } from "./write-brain.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), "ctrlstn-process-"));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
function save(root, kind, id, fields) {
  return saveDefinition(
    { revision: readBrain(root).revision, mode: "edit", kind, id, fields },
    root,
  );
}
test("returns compiles one shared set of instructions, branching routes, and a human input loop", () => {
  const brain = readBrain(),
    p = brain.processes[0];
  assert.equal(p.steps.length, 10);
  assert.equal(p.sipoc.inputs.length, 3);
  assert.deepEqual(
    new Set(p.terminals),
    new Set(["returns.close-case", "returns.decline-return"]),
  );
  assert.ok(
    p.transitions.some(
      (e) =>
        e.from === "returns.needs-input" && e.to === "returns.review-return",
    ),
  );
  assert.equal(
    p.steps.find((s) => s.step_type === "action").action,
    "approve-return",
  );
  assert.match(p.clarification, /inspection/);
  assert.equal(
    p.steps.find((s) => s.id === "returns.issue-refund").step_type,
    "automation-proposal",
  );
});
test("step and SIPOC edits persist once and regenerate the shared model", (t) => {
  const root = workspace(t),
    before = readBrain(root);
  save(root, "process-step", "returns.inspect-item", {
    title: "Inspect the returned shoes",
    body: "Inspect both shoes and record the condition.",
    responsible: "Returns specialist",
  });
  let p = readBrain(root).processes[0],
    step = p.steps.find((s) => s.id === "returns.inspect-item");
  assert.equal(step.title, "Inspect the returned shoes");
  assert.equal(step.responsible, "Returns specialist");
  assert.match(step.body, /Inspect both shoes/);
  assert.match(
    readFileSync(join(root, step.source), "utf8"),
    /Returns specialist/,
  );
  const sipoc = structuredClone(p.sipoc);
  sipoc.inputs[1].title = "Variant details";
  save(root, "process", "returns", { sipoc });
  p = readBrain(root).processes[0];
  assert.ok(
    p.steps.find((s) => s.id === step.id).inputs.includes(sipoc.inputs[1].id),
  );
  assert.equal(p.sipoc.inputs[1].title, "Variant details");
  assert.notEqual(readBrain(root).revision, before.revision);
});
test("invalid process routes are rejected without modifying Markdown", (t) => {
  const root = workspace(t),
    p = readBrain(root).processes[0],
    original = readFileSync(join(root, p.source), "utf8");
  for (const [mutate, expected] of [
    [
      (edges) => {
        edges[0].to = "missing";
      },
      /missing step/,
    ],
    [
      (edges) => {
        edges[0].outcome = "unknown";
      },
      /unknown outcome/,
    ],
    [
      (edges) => {
        edges.push({ ...edges[0] });
      },
      /ambiguous route/,
    ],
    [
      (edges) => {
        edges.splice(0, 1);
      },
      /missing route/,
    ],
    [
      (edges) => {
        edges.find((e) => e.to === "returns.decline-return").to =
          "returns.close-case";
      },
      /unreachable/,
    ],
    [
      (edges) => {
        edges.find((e) => e.from === "returns.needs-input").to =
          "returns.confirm-request";
        edges[0].to = "returns.needs-input";
      },
      /unreachable|no route/,
    ],
  ]) {
    const edges = structuredClone(p.transitions);
    mutate(edges);
    assert.throws(
      () => save(root, "process", "returns", { transitions: edges }),
      expected,
    );
    assert.equal(readFileSync(join(root, p.source), "utf8"), original);
  }
});
test("bad SIPOC and step references cannot be saved", (t) => {
  const root = workspace(t),
    p = readBrain(root).processes[0],
    rev = readBrain(root).revision;
  const sipoc = structuredClone(p.sipoc);
  sipoc.inputs[0].supplied_by = ["missing"];
  assert.throws(
    () => save(root, "process", "returns", { sipoc }),
    /unknown suppliers reference/,
  );
  assert.throws(
    () =>
      save(root, "process-step", "returns.inspect-item", {
        inputs: ["missing"],
      }),
    /unknown inputs reference/,
  );
  assert.throws(
    () =>
      save(root, "process-step", "returns.record-disposition", { outputs: [] }),
    /no producing step/,
  );
  assert.equal(readBrain(root).revision, rev);
});

test("responsible groups persist for mapped and new processes, reject foreign groups and can be cleared", (t) => {
  const root = workspace(t),
    before = readBrain(root),
    original = before.processes[0];
  const group = before.groups[0].id;
  save(root, "process", original.id, { group });
  const assigned = readBrain(root).processes.find((p) => p.id === original.id);
  assert.equal(assigned.group, group);
  assert.deepEqual(assigned.steps, original.steps);
  assert.deepEqual(assigned.lifecycle, original.lifecycle);
  assert.equal(assigned.body, original.body);
  const file = join(root, original.source),
    text = readFileSync(file, "utf8");
  assert.throws(
    () => save(root, "process", original.id, { group: "foreign-group" }),
    /unknown responsible group/,
  );
  assert.equal(readFileSync(file, "utf8"), text);
  saveDefinition(
    {
      revision: readBrain(root).revision,
      mode: "create",
      kind: "process",
      id: "process.grouped",
      fields: {
        title: "Grouped process",
        summary: "Shared process responsibility",
        purpose: "Review work",
        trigger: { kind: "manual", description: "Work arrives" },
        group,
      },
    },
    root,
  );
  assert.equal(
    readBrain(root).processes.find((p) => p.id === "process.grouped").group,
    group,
  );
  save(root, "process", original.id, { group: null });
  assert.equal(
    readBrain(root).processes.find((p) => p.id === original.id).group,
    null,
  );
});

test("process guidance is optional and clearing it preserves routes, trigger evidence and tools", (t) => {
  const root = workspace(t), before = readBrain(root).processes[0];
  save(root, "process", before.id, {
    purpose: "", prerequisites: "", exceptions: "", controls: "", clarification: "",
  });
  const after = readBrain(root).processes.find((p) => p.id === before.id);
  for (const key of ["purpose", "prerequisites", "exceptions", "controls", "clarification"])
    assert.equal(after[key], "");
  assert.deepEqual(after.trigger, before.trigger);
  assert.deepEqual(after.transitions, before.transitions);
  assert.deepEqual(after.tools, before.tools);
  assert.deepEqual(after.steps, before.steps);
  const source = readFileSync(join(root, after.source), "utf8");
  assert.throws(() => save(root, "process", after.id, { exceptions: 42 }), /exceptions must be text/);
  assert.equal(readFileSync(join(root, after.source), "utf8"), source);
});
