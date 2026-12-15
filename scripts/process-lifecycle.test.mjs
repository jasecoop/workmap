import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateProcessReferences } from "./process-references.mjs";
import { compileLifecycle } from "./process-lifecycle.mjs";
import { readBrain, sourceRoot } from "./compile-brain.mjs";
import { saveDefinition } from "./write-brain.mjs";
import { definitionPacket } from "./workspace-files.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";
const objects = [
  {
    id: "proposal",
    properties: [
      { id: "status", type: "enum", options: ["draft", "review", "approved"] },
      { id: "cost", type: "number" },
    ],
  },
];
const actions = [
  {
    id: "submit",
    object: "proposal",
    preconditions: [{ property: "status", equals: "draft" }],
    effects: [{ property: "status", set: "review" }],
  },
];
const container = () => ({
  id: "approval",
  title: "Approval",
  object: "proposal",
  state_property: "status",
  parent: null,
  notes: "",
  states: [
    { value: "draft", label: "Draft", initial: true, terminal: false },
    { value: "review", label: "In review", initial: false, terminal: true },
  ],
  transitions: [
    {
      id: "submit",
      title: "Submit",
      from: "draft",
      to: "review",
      action: "submit",
      step: "prepare",
      trigger: "manual",
      notes: "",
    },
  ],
});
const process = (c) => ({
  source: "processes/approval/process.md",
  steps: ["prepare"],
  lifecycle: { version: 1, notes: "Proposed", containers: c },
});
test("lifecycle binds states, action effects and procedure references without manufacturing execution", () => {
  const result = compileLifecycle(process([container()]), objects, actions);
  assert.deepEqual(result.containers[0].issues, []);
  assert.equal(result.containers[0].transitions[0].step, "prepare");
  assert.equal(result.executable, undefined);
  assert.deepEqual(
    compileLifecycle({ source: "legacy.md" }, objects, actions).containers,
    [],
  );
});
test("invalid lifecycle references and action effects cannot compile", () => {
  for (const [mutate, pattern] of [
    [(c) => (c.object = "foreign-company-object"), /unknown object/],
    [(c) => (c.state_property = "cost"), /text or enum/],
    [(c) => (c.states[0].value = "invented"), /not an allowed value/],
    [(c) => c.states.push({ ...c.states[0] }), /duplicate state/],
    [(c) => (c.transitions[0].action = "missing"), /unknown action/],
    [(c) => (c.transitions[0].step = "missing"), /unknown step/],
    [(c) => (c.transitions[0].to = "draft"), /must change state/],
    [(c) => (c.states[0].terminal = true), /terminal state/],
    [(c) => (c.transitions[0].trigger = "external"), /external transitions/],
    [(c) => (c.transitions[0].automation = "robotic"), /invalid automation/],
    [(c) => (c.transitions[0].automation = "automated"), /automated steps are automatic/],
    [(c) => (c.transitions[0].automation_potential = "magic"), /invalid automation_potential/],
    [(c) => (c.transitions[0].instructions = "Do it"), /list of short lines/],
    [(c) => (c.transitions[0].instructions = ["Check it", ""]), /list of short lines/],
    [
      (c) => {
        c.transitions[0].from = "review";
        c.transitions[0].to = "draft";
        c.states[1].terminal = false;
      },
      /does not set/,
    ],
  ]) {
    const c = container();
    mutate(c);
    assert.throws(
      () => compileLifecycle(process([c]), objects, actions),
      pattern,
    );
  }
  const wrongObject = [{ ...actions[0], object: "other" }];
  assert.throws(
    () => compileLifecycle(process([container()]), objects, wrongObject),
    /target the container/,
  );
  const wrongPrecondition = [
    {
      ...actions[0],
      preconditions: [{ property: "status", equals: "approved" }],
    },
  ];
  assert.throws(
    () => compileLifecycle(process([container()]), objects, wrongPrecondition),
    /precondition conflicts/,
  );
});
test("a step records how it's done and what it could become", () => {
  const c = container();
  Object.assign(c.transitions[0], {
    automation: "assisted",
    automation_potential: "automated",
  });
  const [compiled] = compileLifecycle(process([c]), objects, actions).containers;
  assert.equal(compiled.transitions[0].automation, "assisted");
  assert.equal(compiled.transitions[0].automation_potential, "automated");
});
test("incomplete and automatic mappings remain drafts with visible issues", () => {
  const c = container();
  c.object = null;
  c.state_property = null;
  c.transitions[0].action = null;
  c.transitions[0].trigger = "automatic";
  const result = compileLifecycle(process([c]), objects, actions).containers[0];
  assert.ok(result.issues.some((i) => i.includes("process object")));
  assert.ok(result.issues.some((i) => i.includes("ontology action")));
  assert.ok(result.issues.some((i) => i.includes("no executor")));
});
test("nested containers reject cycles and duplicate object/property bindings", () => {
  const a = container(),
    b = {
      ...container(),
      id: "child",
      object: null,
      state_property: null,
      parent: "approval",
      transitions: [],
    };
  assert.equal(
    compileLifecycle(process([a, b]), objects, actions).containers[1].parent,
    "approval",
  );
  a.parent = "child";
  assert.throws(
    () => compileLifecycle(process([a, b]), objects, actions),
    /cycle/,
  );
  a.parent = null;
  b.object = "proposal";
  b.state_property = "status";
  assert.throws(
    () => compileLifecycle(process([a, b]), objects, actions),
    /single container/,
  );
});
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), "lifecycle-test-"));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
test("process creation writes its own shelf and lifecycle edits preserve procedure evidence", (t) => {
  const root = workspace(t);
  saveDefinition(
    {
      revision: readBrain(root).revision,
      mode: "create",
      kind: "process",
      id: "process.approval",
      fields: {
        title: "Approval",
        summary: "Review an item",
        purpose: "An agreed decision",
        trigger: { kind: "manual", description: "Reviewer opens the item" },
        body: "Source notes",
      },
    },
    root,
  );
  let b = readBrain(root),
    p = b.processes.find((p) => p.id === "process.approval");
  assert.equal(p.source, "processes/process.approval/process.md");
  assert.equal(p.definition_stage, "discovery");
  assert.deepEqual(p.lifecycle.containers, []);
  const mapped = b.processes.find((p) => p.id === "returns"),
    oldDoc = b.documents.find((d) => d.id === mapped.id);
  saveDefinition(
    {
      revision: b.revision,
      mode: "edit",
      kind: "process",
      id: mapped.id,
      fields: {
        lifecycle: { version: 1, notes: "Need mapping", containers: [] },
      },
    },
    root,
  );
  b = readBrain(root);
  const newDoc = b.documents.find((d) => d.id === mapped.id);
  assert.deepEqual(newDoc.sipoc, oldDoc.sipoc);
  assert.deepEqual(newDoc.transitions, oldDoc.transitions);
  assert.equal(newDoc.body, oldDoc.body);
  assert.deepEqual(newDoc.sources, oldDoc.sources);
  assert.match(readFileSync(join(root, mapped.source), "utf8"), /lifecycle:/);
});
test("invalid or stale lifecycle saves leave source unchanged", (t) => {
  const root = workspace(t),
    b = readBrain(root),
    p = b.processes[0],
    before = readFileSync(join(root, p.source), "utf8");
  const req = {
    revision: b.revision,
    mode: "edit",
    kind: "process",
    id: p.id,
    fields: { lifecycle: process([container()]).lifecycle },
  };
  assert.throws(() => saveDefinition(req, root), /unknown object/);
  assert.equal(readFileSync(join(root, p.source), "utf8"), before);
  assert.throws(
    () => saveDefinition({ ...req, revision: "stale" }, root),
    /changed since/,
  );
  assert.equal(readFileSync(join(root, p.source), "utf8"), before);
});

test("agents can discover lifecycle bindings from either the process or ontology action", (t) => {
  const root = workspace(t),
    b = readBrain(root),
    p = b.processes.find((p) => p.id === "returns");
  const c = {
    ...container(),
    object: "return",
    states: [
      {
        value: "Requested",
        label: "Requested",
        initial: true,
        terminal: false,
      },
      { value: "Approved", label: "Approved", initial: false, terminal: true },
    ],
    transitions: [
      {
        id: "approve",
        title: "Approve",
        from: "Requested",
        to: "Approved",
        action: "approve-return",
        step: null,
        trigger: "manual",
        notes: "",
      },
    ],
  };
  saveDefinition(
    {
      revision: b.revision,
      mode: "edit",
      kind: "process",
      id: p.id,
      fields: { lifecycle: process([c]).lifecycle },
    },
    root,
  );
  const next = readBrain(root);
  assert.match(
    definitionPacket(root, next, p.id),
    /approve-return: business-map\/actions\/approve-return.md/,
  );
  assert.match(
    definitionPacket(root, next, "approve-return"),
    /returns: processes\//,
  );
});

test("canvas supports unconnected action drafts but still rejects broken state IDs", () => {
  const c = container();
  c.transitions[0].from = null;
  c.transitions[0].to = null;
  const result = compileLifecycle(process([c]), objects, actions).containers[0];
  assert.ok(
    result.issues.some((issue) => issue.includes("input and output states")),
  );
  assert.ok(result.issues.some((issue) => issue.includes("not reachable")));
  c.transitions[0].from = "missing";
  assert.throws(
    () => compileLifecycle(process([c]), objects, actions),
    /missing state/,
  );
  c.transitions[0].from = undefined;
  assert.throws(
    () => compileLifecycle(process([c]), objects, actions),
    /missing state/,
  );
});

test("canvas positions and nested process definitions round-trip through Markdown", (t) => {
  const root = workspace(t),
    b = readBrain(root),
    p = b.processes[0];
  const parent = {
    ...container(),
    object: null,
    state_property: null,
    transitions: [],
    position: { x: 32, y: -64 },
  };
  parent.states[0].position = { x: -128, y: 256 };
  const child = {
    ...container(),
    id: "nested",
    parent: parent.id,
    object: null,
    state_property: null,
    position: { x: 320, y: 320 },
  };
  child.transitions[0] = {
    ...child.transitions[0],
    from: null,
    to: null,
    action: null,
    step: null,
    trigger: "automatic",
    position: { x: 576, y: 192 },
  };
  const lifecycle = process([parent, child]).lifecycle;
  saveDefinition(
    {
      revision: b.revision,
      mode: "edit",
      kind: "process",
      id: p.id,
      fields: { lifecycle },
    },
    root,
  );
  const actual = readBrain(root).processes.find(
    (item) => item.id === p.id,
  ).lifecycle;
  assert.deepEqual(actual.containers[0].states[0].position, {
    x: -128,
    y: 256,
  });
  assert.equal(actual.containers[1].parent, parent.id);
  assert.equal(actual.containers[1].transitions[0].from, null);
  assert.deepEqual(actual.containers[1].transitions[0].position, {
    x: 576,
    y: 192,
  });
  assert.match(readFileSync(join(root, p.source), "utf8"), /position:/);
});

test("canvas rejects malformed positions without accepting non-finite coordinates", () => {
  for (const bad of [
    null,
    { x: NaN, y: 0 },
    { x: 0, y: Infinity },
    { x: "32", y: 0 },
    { x: 1000001, y: 0 },
  ]) {
    for (const select of [
      (c) => c,
      (c) => c.states[0],
      (c) => c.transitions[0],
    ]) {
      const c = container();
      select(c).position = bad;
      assert.throws(
        () => compileLifecycle(process([c]), objects, actions),
        /canvas position/,
      );
    }
  }
});

test("canvas connection sides validate and remain part of compiled definitions", () => {
  const c = container();
  c.transitions[0].handles = {
    input: ["top", "bottom"],
    output: ["right", "left"],
  };
  assert.deepEqual(
    compileLifecycle(process([c]), objects, actions).containers[0]
      .transitions[0].handles,
    c.transitions[0].handles,
  );
  for (const handles of [
    null,
    [],
    { input: ["left"] },
    { input: ["wrong", "left"] },
    { other: ["top", "bottom"] },
  ]) {
    c.transitions[0].handles = handles;
    assert.throws(
      () => compileLifecycle(process([c]), objects, actions),
      /connection handle/,
    );
  }
});

const composition = () => ({
  id: "overview",
  title: "Company",
  parent: null,
  object: null,
  state_property: null,
  notes: "",
  states: [],
  transitions: [],
  references: [
    { id: "first", process: "a", position: { x: 0, y: 0 } },
    { id: "second", process: "b", position: { x: 448, y: 0 } },
  ],
  handoffs: [
    {
      id: "forward",
      title: "Proposal",
      from: "reference:first",
      to: "reference:second",
      kind: "handoff",
      object: "proposal",
      notes: "",
    },
    {
      id: "back",
      title: "Feedback",
      from: "reference:second",
      to: "reference:first",
      kind: "feedback",
      object: null,
      notes: "",
    },
  ],
});
test("composition maps permit shared process references and feedback without invented state bindings", () => {
  const c = composition();
  const actual = compileLifecycle(process([c]), objects, actions, [
    { id: "a" },
    { id: "b" },
  ]).containers[0];
  assert.deepEqual(actual.issues, []);
  assert.deepEqual(actual.references, c.references);
  assert.deepEqual(actual.handoffs, c.handoffs);
  for (const [mutate, error] of [
    [
      (c) => (c.references[0].process = "missing"),
      /unknown referenced process/,
    ],
    [
      (c) => c.references.push({ ...c.references[0] }),
      /duplicate process reference/,
    ],
    [(c) => (c.references[0].position.x = Infinity), /canvas position/],
    [(c) => c.references.pop(), /handoff must connect/],
    [(c) => (c.handoffs[0].object = "missing"), /unknown handoff object/],
    [(c) => (c.handoffs[0].to = c.handoffs[0].from), /handoff must connect/],
  ]) {
    const bad = composition();
    mutate(bad);
    assert.throws(
      () =>
        compileLifecycle(process([bad]), objects, actions, [
          { id: "a" },
          { id: "b" },
        ]),
      error,
    );
  }
});
test("process composition accepts reuse but rejects nesting cycles and multiple company roots", () => {
  const p = (id, targets = []) => ({
    id,
    source: id,
    lifecycle: {
      containers: [{ references: targets.map((process) => ({ process })) }],
    },
  });
  const records = [
    p("company", ["a", "b"]),
    p("a", ["shared"]),
    p("b", ["shared"]),
    p("shared"),
  ];
  records[0].process_role = "company-root";
  assert.doesNotThrow(() => validateProcessReferences(records));
  records[3].lifecycle.containers[0].references.push({ process: "company" });
  assert.throws(() => validateProcessReferences(records), /cycle/);
  records[3].lifecycle.containers[0].references = [{ process: "missing" }];
  assert.throws(
    () => validateProcessReferences(records),
    /unknown referenced process/,
  );
  records[3].lifecycle.containers[0].references = [];
  records[1].process_role = "company-root";
  assert.throws(() => validateProcessReferences(records), /Only one company/);
});
test("object mentions are explicit validated references, not inferred words", () => {
  const c = container();
  c.transitions[0].title = "Submit proposal";
  assert.equal(
    compileLifecycle(process([c]), objects, actions).containers[0]
      .transitions[0].mentions,
    undefined,
  );
  c.transitions[0].mentions = [{ object: "proposal", label: "proposal" }];
  assert.deepEqual(
    compileLifecycle(process([c]), objects, actions).containers[0]
      .transitions[0].mentions,
    c.transitions[0].mentions,
  );
  c.transitions[0].mentions[0].object = "unknown";
  assert.throws(
    () => compileLifecycle(process([c]), objects, actions),
    /unknown mentioned object/,
  );
  c.transitions[0].mentions[0] = { object: "proposal", label: "absent" };
  assert.throws(
    () => compileLifecycle(process([c]), objects, actions),
    /label must appear/,
  );
});
test("company references and handoffs persist through validated saves and agent discovery", (t) => {
  const root = workspace(t);
  const c = composition();
  c.references = [
    { id: "returns", process: "returns", position: { x: 64, y: 32 } },
    { id: "reused", process: "returns", position: { x: 448, y: 32 } },
  ];
  c.handoffs = [
    {
      ...c.handoffs[0],
      from: "reference:returns",
      to: "reference:reused",
      object: "return",
    },
  ];
  saveDefinition(
    {
      revision: readBrain(root).revision,
      mode: "create",
      kind: "process",
      id: "process.company-map",
      fields: {
        title: "Company processes",
        summary: "Process map",
        purpose: "Connect definitions",
        process_role: "company-root",
        trigger: { kind: "manual", description: "Explore" },
        body: "Source evidence",
        lifecycle: process([c]).lifecycle,
      },
    },
    root,
  );
  const b = readBrain(root),
    saved = b.processes.find((p) => p.id === "process.company-map");
  assert.equal(saved.process_role, "company-root");
  assert.deepEqual(saved.lifecycle.containers[0].references, c.references);
  assert.deepEqual(saved.lifecycle.containers[0].handoffs, c.handoffs);
  assert.match(definitionPacket(root, b, saved.id), /returns: processes\//);
  assert.match(
    definitionPacket(root, b, "returns"),
    /process.company-map: processes\//,
  );
  assert.match(
    definitionPacket(root, b, "return"),
    /process.company-map: processes\//,
  );
  const before = readFileSync(join(root, saved.source), "utf8");
  const invalid = composition();
  invalid.references = [{ id: "self", process: saved.id }];
  invalid.handoffs = [];
  assert.throws(
    () =>
      saveDefinition(
        {
          revision: b.revision,
          mode: "edit",
          kind: "process",
          id: saved.id,
          fields: { lifecycle: process([invalid]).lifecycle },
        },
        root,
      ),
    /cycle/,
  );
  assert.equal(readFileSync(join(root, saved.source), "utf8"), before);
});

test("start events support ontology, schedule, process and parent entries without executing", () => {
  const c = container();
  c.references = [{ id: "other", process: "process.other" }];
  const events = [
    { kind: "manual" }, { kind: "parent" },
    { kind: "manual", who: [{ object: "proposal" }, { name: "A walk-in" }] },
    { kind: "schedule", frequency: "weekly", time: "09:30", timezone: "Europe/London", weekday: 1, day: 1 },
    { kind: "object-change", object: "proposal", property: "status", value: "approved" },
    { kind: "process", process: "process.other", signal: "handoff" },
    { kind: "external", source: "Website form", event: "Submission received" },
  ];
  c.starts = events.map((event, i) => ({ id: `start-${i}`, event, target: ["state:draft", "transition:submit", "reference:other"][i % 3], position: { x: -320, y: i * 192 }, handles: ["right", "left"] }));
  const result = compileLifecycle(process([c]), objects, actions, [{ id: "process.other" }]);
  assert.deepEqual(result.containers[0].starts, c.starts);
  assert.ok(result.containers[0].issues.some((i) => i.includes("no event listener")));
  assert.equal(result.executable, undefined);
});

test("start validation rejects foreign references, invalid schedules and incoming/cross-map connections", () => {
  const valid = { id: "entry", event: { kind: "manual" }, target: "state:draft" };
  for (const [change, pattern] of [
    [{ target: "start:entry" }, /start target/],
    [{ target: "state:foreign" }, /start target/],
    [{ event: { kind: "unknown" } }, /event kind/],
    [{ event: { kind: "object-change", object: "foreign", property: "status", value: null } }, /unknown start object/],
    [{ event: { kind: "object-change", object: "proposal", property: "cost", value: null } }, /start property/],
    [{ event: { kind: "object-change", object: "proposal", property: "status", value: "invented" } }, /allowed property value/],
    [{ event: { kind: "process", process: "foreign", signal: "completed" } }, /start process/],
    [{ event: { kind: "external", source: "", event: "submission" } }, /source and event/],
    [{ event: { kind: "schedule", frequency: "daily", time: "25:30", timezone: "UTC", weekday: 1, day: 1 } }, /valid time/],
    [{ event: { kind: "schedule", frequency: "daily", time: "09:30", timezone: "Invalid/Zone", weekday: 1, day: 1 } }, /timezone/],
    [{ handles: ["middle", "left"] }, /connection handles/],
    [{ event: { kind: "manual", who: [{ object: "foreign" }] } }, /unknown asking object/],
    [{ event: { kind: "manual", who: [{ object: "proposal", name: "Client" }] } }, /one person, department, object or name/],
  ]) {
    const c = container(); c.starts = [{ ...valid, ...change }];
    assert.throws(() => compileLifecycle(process([c]), objects, actions), pattern);
  }
  const c = container(); c.starts = [valid, valid];
  assert.throws(() => compileLifecycle(process([c]), objects, actions), /duplicate start/);
});

test("sticky notes sit anywhere on a map and need an ID, text and a known colour", () => {
  const c = container();
  c.stickies = [
    { id: "note-1", text: "Ask the client about lead times", color: "pink", position: { x: 640, y: -320 } },
    { id: "note-2", text: "" },
  ];
  assert.deepEqual(compileLifecycle(process([c]), objects, actions).containers[0].stickies, c.stickies);
  for (const [note, pattern] of [
    [{ id: "Note 1", text: "x" }, /stable ID/],
    [{ id: "note-1", text: 7 }, /2,000 characters/],
    [{ id: "note-1", text: "x".repeat(2001) }, /2,000 characters/],
    [{ id: "note-1", text: "x", color: "orange" }, /colour/],
    [{ id: "note-1", text: "x", position: { x: "a", y: 0 } }, /canvas position/],
  ]) {
    const bad = container(); bad.stickies = [note];
    assert.throws(() => compileLifecycle(process([bad]), objects, actions), pattern);
  }
  const twice = container(); twice.stickies = [{ id: "n", text: "a" }, { id: "n", text: "b" }];
  assert.throws(() => compileLifecycle(process([twice]), objects, actions), /sticky note ID/);
});

test("an entry action can create its first state without an input state", () => {
  const c = container();
  c.states = [c.states[1]];
  c.transitions[0].from = null;
  c.starts = [{ id: "entry", event: { kind: "manual" }, target: "transition:submit" }];
  const result = compileLifecycle(process([c]), objects, actions).containers[0];
  assert.ok(!result.issues.some((i) => /initial state|not reachable|input and output/.test(i)));
});

test("start nodes round-trip through Markdown and rejected saves preserve the original", (t) => {
  const root = workspace(t), b = readBrain(root), p = b.processes.find((p) => p.id === "returns");
  const c = { id: "root", title: "Returns", parent: null, object: null, state_property: null, notes: "", states: [], transitions: [], starts: [{ id: "entry", event: { kind: "object-change", object: "return", property: "status", value: "Requested" }, target: null, position: { x: 0, y: 0 } }] };
  saveDefinition({ revision: b.revision, mode: "edit", kind: "process", id: p.id, fields: { lifecycle: process([c]).lifecycle } }, root);
  const saved = readBrain(root);
  assert.deepEqual(saved.processes.find((p) => p.id === "returns").lifecycle.containers[0].starts, c.starts);
  assert.match(definitionPacket(root, saved, "return"), /returns/);
  const before = readFileSync(join(root, p.source), "utf8");
  c.starts[0].target = "state:missing";
  assert.throws(() => saveDefinition({ revision: saved.revision, mode: "edit", kind: "process", id: p.id, fields: { lifecycle: process([c]).lifecycle } }, root), /start target/);
  assert.equal(readFileSync(join(root, p.source), "utf8"), before);
});

test("object and property mentions are canonical Markdown links and survive process saves", async (t) => {
  const { referenceLink, referenceParts, referenceText, resolveReference } = await import("../src/lib/entity-references.mjs");
  const root = workspace(t), initial = readBrain(root), p = initial.processes.find((p) => p.id === "returns");
  const object = initial.objects.find((o) => o.id === "return"), property = object.properties.find((p) => p.id === "status");
  const objectLink = referenceLink({ object: object.id, label: "return", source: object.source }, p.source);
  const propertyLink = referenceLink({ object: object.id, property: property.id, label: "return · status", source: property.source }, p.source);
  const summary = `Review ${objectLink} when ${propertyLink} changes. ${objectLink}`;
  saveDefinition({ revision: initial.revision, mode: "edit", kind: "process", id: p.id, fields: { title: `Review ${objectLink}`, summary, prerequisites: `Check ${propertyLink}`, body: `Evidence for ${objectLink}` } }, root);
  const after = readBrain(root), saved = after.processes.find((p) => p.id === "returns");
  assert.equal(saved.summary, summary);
  assert.equal(referenceText(saved.summary), "Review Return when Return · status changes. Return");
  assert.equal(referenceParts(summary).filter((p) => p.object).length, 3);
  for (const ref of referenceParts(summary).filter((p) => p.object)) assert.equal(resolveReference(p.source, ref.href), object.source);
  assert.match(readFileSync(join(root, p.source), "utf8"), /object:return/);
  assert.match(definitionPacket(root, after, "returns"), /return: business-map\/objects\/return.md/);
  assert.match(definitionPacket(root, after, "return"), /returns/);
});

test("entity mentions reject foreign or mismatched links without modifying sources", async (t) => {
  const { referenceLink } = await import("../src/lib/entity-references.mjs");
  const root = workspace(t), b = readBrain(root), p = b.processes[0], before = readFileSync(join(root, p.source), "utf8");
  const object = b.objects[0];
  for (const item of [
    { object: "foreign", label: "Foreign", source: object.source },
    { object: object.id, property: "missing-property", label: "Missing", source: object.source },
    { object: object.id, label: "Wrong path", source: "business-map/objects/other.md" },
    { object: object.id, label: "Outside", source: "../../outside.md" },
  ]) {
    assert.throws(() => saveDefinition({ revision: b.revision, mode: "edit", kind: "process", id: p.id, fields: { summary: referenceLink(item, p.source) } }, root), /entity reference/);
    assert.equal(readFileSync(join(root, p.source), "utf8"), before);
  }
});

test("shared properties link to their shared definition while retaining the owning object", async (t) => {
  const { referenceLink, referenceParts, resolveReference } = await import("../src/lib/entity-references.mjs");
  const root = workspace(t), b = readBrain(root), p = b.processes[0];
  const object = b.objects.find((o) => o.properties.some((p) => p.shared));
  const property = object.properties.find((p) => p.shared);
  const link = referenceLink({ object: object.id, property: property.id, label: `${object.name} · ${property.name}`, source: property.source }, p.source);
  saveDefinition({ revision: b.revision, mode: "edit", kind: "process", id: p.id, fields: { summary: link } }, root);
  const after = readBrain(root), ref = referenceParts(after.processes.find((item) => item.id === p.id).summary)[0];
  assert.equal(ref.object, object.id);
  assert.equal(ref.property, property.id);
  assert.equal(resolveReference(p.source, ref.href), property.source);
  assert.ok(definitionPacket(root, after, p.id).includes(property.definitionId));
});

test("reference links escape labels and paths and stay plain text for unsafe destinations", async () => {
  const { referenceLink, referenceParts, referenceText, resolveReference } = await import("../src/lib/entity-references.mjs");
  const source = "processes/example/steps/prepare.md", target = "business-map/objects/A [draft] (1).md";
  const link = referenceLink({ object: "draft", label: "draft [review]", source: target }, source);
  assert.equal(referenceText(link), "Draft [review]");
  assert.equal(resolveReference(source, referenceParts(link)[0].href), target);
  assert.equal(resolveReference(source, "javascript:alert(1)"), null);
  assert.equal(resolveReference(source, "../../../../outside.md"), null);
  assert.equal(referenceText("ordinary @text and [website](https://example.com)"), "ordinary @text and [website](https://example.com)");
});

test("a step can name the tools it uses, and only known tools", () => {
  const tools = [{ id: "hubspot" }, { id: "gmail" }];
  const withTools = (list) => {
    const c = container();
    c.transitions[0].tools = list;
    return process([c]);
  };
  const result = compileLifecycle(withTools(["hubspot", "gmail"]), objects, actions, [], tools);
  assert.deepEqual(result.containers[0].transitions[0].tools, ["hubspot", "gmail"]);
  // Steps without tools are unchanged.
  assert.equal(
    compileLifecycle(process([container()]), objects, actions, [], tools).containers[0].transitions[0].tools,
    undefined,
  );
  assert.throws(
    () => compileLifecycle(withTools(["xero"]), objects, actions, [], tools),
    /unknown tool xero on “Submit”/,
  );
  assert.throws(
    () => compileLifecycle(withTools(["gmail", "gmail"]), objects, actions, [], tools),
    /duplicate step tool/,
  );
  assert.throws(
    () => compileLifecycle(withTools("gmail"), objects, actions, [], tools),
    /step tools must be a list/,
  );
});
test("a step can name its owner (a person or a department) and the objects it reads", () => {
  const people = [{ id: "helen" }];
  const groups = [{ id: "sales" }];
  const withStep = (fields) => {
    const c = container();
    Object.assign(c.transitions[0], fields);
    return process([c]);
  };
  const compile = (fields) =>
    compileLifecycle(withStep(fields), objects, actions, [], [], { people, groups });
  for (const owner of ["helen", "sales"])
    assert.equal(compile({ owner }).containers[0].transitions[0].owner, owner);
  assert.deepEqual(
    compile({ inputs: ["proposal"] }).containers[0].transitions[0].inputs,
    ["proposal"],
  );
  assert.throws(() => compile({ owner: "nobody" }), /unknown owner nobody on “Submit”/);
  assert.throws(() => compile({ inputs: ["invoice"] }), /unknown input object invoice/);
  assert.throws(() => compile({ inputs: ["proposal", "proposal"] }), /duplicate step input/);
});

test("a review follows its action and says where it's asked; who can be an area or an AI app", () => {
  const c = container();
  c.transitions[0] = { ...c.transitions[0], to: null, by: "sales" };
  c.transitions.push({
    id: "check",
    title: "Review: Submit",
    from: null,
    to: "review",
    after: "submit",
    action: null,
    step: null,
    trigger: "manual",
    notes: "",
    ai: "Claude Code",
    review: { via: "slack", where: "#approvals", checks: ["Price"], approved: "✅", changes: "Reply" },
  });
  const context = { groups: [{ id: "sales" }] };
  assert.doesNotThrow(() => compileLifecycle(process([c]), objects, actions, [], [], context));
  const bad = (edit, message) => {
    const copy = structuredClone(c);
    edit(copy.transitions[1]);
    assert.throws(() => compileLifecycle(process([copy]), objects, actions, [], [], context), message);
  };
  bad((t) => (t.after = "nowhere"), /isn't on this map/);
  bad((t) => (t.from = "draft"), /starts from no state/);
  bad((t) => (t.review.via = "fax"), /review channel/);
  bad((t) => (t.ai = "Fax machine"), /unknown skill or AI app/);
});
test("node codes are a letter for the kind and a number, unique in the map", () => {
  const coded = container();
  coded.states = coded.states.map((s, i) => ({ ...s, code: `S${i + 1}` }));
  coded.states[1].stopped = true;
  coded.transitions[0].code = "A1";
  coded.last_codes = { S: 2, A: 1 };
  assert.deepEqual(compileLifecycle(process([coded]), objects, actions).containers[0].issues, []);
  const wrongLetter = container();
  wrongLetter.transitions[0].code = "S1";
  assert.throws(() => compileLifecycle(process([wrongLetter]), objects, actions), /step code S1/);
  const twice = container();
  twice.states = twice.states.map((s) => ({ ...s, code: "S1" }));
  assert.throws(() => compileLifecycle(process([twice]), objects, actions), /duplicate state code/);
  const stoppedMiddle = container();
  stoppedMiddle.states[0].stopped = true;
  assert.throws(() => compileLifecycle(process([stoppedMiddle]), objects, actions), /only an end state/);
});
test("a step can make or change other objects, each with a state", () => {
  const withOut = container();
  withOut.transitions[0].outputs = [{ object: "quote", state: "Draft" }];
  const quote = { id: "quote", properties: [] };
  assert.deepEqual(
    compileLifecycle(process([withOut]), [...objects, quote], actions).containers[0].issues,
    [],
  );
  const own = container();
  own.transitions[0].outputs = [{ object: "proposal", state: "Draft" }];
  assert.throws(() => compileLifecycle(process([own]), objects, actions), /moves by `to`/);
  const unknown = container();
  unknown.transitions[0].outputs = [{ object: "nope" }];
  assert.throws(() => compileLifecycle(process([unknown]), objects, actions), /unknown output object/);
});
