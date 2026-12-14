import test from "node:test";
import assert from "node:assert/strict";
import {
  actionsOf,
  buildLifecycle,
  listFromMap,
  mergeLifecycle,
  withReview,
  mentionsIn,
  processesOf,
  relink,
  shiftAfter,
  soundsBig,
  summaryOf,
} from "./wizard-model.mjs";
import { compileLifecycle } from "../../../scripts/process-lifecycle.mjs";

const draft = (steps) => ({
  title: "Handle a new job",
  group: null,
  audience: "team",
  trigger: "Customer gets in touch",
  done: "Paid",
  stopped: "Job turned down",
  steps: steps.map(([title, kind = "action"], i) => ({
    id: `s${i}`,
    title,
    kind,
  })),
});

test("a list of actions and processes becomes one map in order", () => {
  const model = buildLifecycle(
    draft([
      ["Quote the job", "process"],
      ["Book it in"],
      ["Do the work", "process"],
      ["Send the invoice"],
      ["", "action"],
    ]),
  );
  const [root, ...children] = model.containers;
  assert.deepEqual(
    children.map((c) => [c.title, c.parent]),
    [
      ["Quote the job", "main"],
      ["Do the work", "main"],
    ],
  );
  assert.equal(root.starts[0].label, "Customer gets in touch");
  assert.equal(root.starts[0].target, "container:process-s0");
  assert.deepEqual(
    root.handoffs.map((h) => [h.from, h.to]),
    [
      ["container:process-s0", "transition:step-s1"],
      ["transition:step-s1", "container:process-s2"],
      ["container:process-s2", "transition:step-s3"],
    ],
  );
  // The last step ends the map; blank lines are left out.
  assert.equal(root.transitions.at(-1).to, "done");
  assert.deepEqual(
    root.states.map((s) => [s.label, s.terminal]),
    [
      ["Paid", true],
      ["Job turned down", true],
    ],
  );
  assert.deepEqual(actionsOf(model).map((t) => t.title), [
    "Book it in",
    "Send the invoice",
  ]);
  assert.equal(processesOf(model).length, 2);
});

test("the map the wizard builds passes the folder's lifecycle checks", () => {
  const lifecycle = buildLifecycle(
    draft([["Quote the job", "process"], ["Book it in"], ["Get paid", "process"]]),
  );
  assert.doesNotThrow(() =>
    compileLifecycle(
      { source: "processes/new/process.md", steps: [], lifecycle },
      [],
      [],
    ),
  );
});

test("rows run back and forth so each row's last step sits above the next", () => {
  const root = buildLifecycle(
    draft([["A"], ["B"], ["C"], ["D"], ["E"]]),
  ).containers[0];
  const at = (title) => root.transitions.find((t) => t.title === title).position;
  assert.deepEqual(at("C"), { x: 768, y: 0 });
  assert.deepEqual(at("D"), { x: 768, y: 288 });
  assert.deepEqual(at("E"), { x: 384, y: 288 });
});

test("making room for a review moves only what comes after, in its row", () => {
  const model = buildLifecycle(draft([["A"], ["B"], ["C"], ["D"], ["E"]]));
  const moved = shiftAfter(model, { x: 768, y: 288 }, 352);
  const at = (title) =>
    moved.containers[0].transitions.find((t) => t.title === title).position;
  // Row two runs right to left: E (after D) moves further left.
  assert.deepEqual(at("E"), { x: 32, y: 288 });
  assert.deepEqual(at("B"), { x: 384, y: 0 });
  const linked = relink(model, "transition:step-s0", "transition:review");
  assert.equal(linked.containers[0].handoffs[0].from, "transition:review");
});

test("hints and mentions", () => {
  assert.equal(soundsBig("Chase payment"), true);
  assert.equal(soundsBig("Pack and ship the order"), true);
  assert.equal(soundsBig("Book it in"), false);
  assert.deepEqual(
    mentionsIn("She puts the total into Xero as a draft.", [
      { id: "xero", title: "Xero" },
      { id: "gmail", title: "Gmail" },
    ]).map((t) => t.id),
    ["xero"],
  );
  assert.equal(
    summaryOf(draft([])),
    "From “Customer gets in touch” to “Paid”.",
  );
});

test("editing the list after working on the map keeps that work", () => {
  const first = buildLifecycle(draft([["Quote the job", "process"], ["Book it in"]]));
  // On the map: a decision and a wait; later stages: who and a review.
  let worked = {
    ...first,
    containers: first.containers.map((c) =>
      c.parent
        ? c
        : {
            ...c,
            states: [
              ...c.states,
              { value: "waiting", label: "Waiting", initial: false, terminal: false },
            ],
            decisions: [{ id: "d1", at: "waiting", question: "Take it on?" }],
            transitions: c.transitions.map((t) =>
              t.id === "step-s1"
                ? { ...t, by: "sales", automation: "manual", instructions: ["Check the calendar."] }
                : t,
            ),
          },
    ),
  };
  worked = withReview(worked, "step-s1");
  // Back in the list: rename a step and add one.
  const next = mergeLifecycle(
    worked,
    buildLifecycle(
      draft([["Quote the job", "process"], ["Book the job in"], ["Send the invoice"]]),
    ),
  );
  const root = next.containers[0];
  const booked = root.transitions.find((t) => t.id === "step-s1");
  assert.equal(booked.title, "Book the job in");
  assert.equal(booked.by, "sales");
  assert.deepEqual(booked.instructions, ["Check the calendar."]);
  const review = root.transitions.find((t) => t.review);
  assert.equal(review.after, "step-s1");
  // The review now leads on to the new step.
  assert.ok(
    root.handoffs.some(
      (h) => h.from === `transition:${review.id}` && h.to === "transition:step-s2",
    ),
  );
  assert.equal(root.decisions[0].at, "waiting");
  assert.ok(root.states.some((s) => s.value === "waiting"));
  assert.doesNotThrow(() =>
    compileLifecycle({ source: "x", steps: [], lifecycle: next }, [], [], [], [], {
      groups: [{ id: "sales" }],
    }),
  );
});

test("renaming or deleting a step on the map changes the list", () => {
  const d = draft([["Quote the job"], ["Book it in"], ["Do the work", "process"]]);
  const before = buildLifecycle(d);
  const after = {
    ...before,
    containers: before.containers
      .filter((c) => c.id !== "process-s2")
      .map((c) =>
        c.parent
          ? c
          : {
              ...c,
              transitions: c.transitions.map((t) =>
                t.id === "step-s0" ? { ...t, title: "Price the job" } : t,
              ),
            },
      ),
  };
  // A line typed since the map was drawn isn't on either map: it stays.
  const typed = { ...d, steps: [...d.steps, { id: "s9", title: "New", kind: "action" }] };
  assert.deepEqual(
    listFromMap(typed, before, after).steps.map((s) => s.title),
    ["Price the job", "Book it in", "New"],
  );
  assert.equal(listFromMap(d, before, before), d);
});
