import test from "node:test";
import assert from "node:assert/strict";
import {
  automationSummary,
  levelOf,
  matchesFilter,
  potentialOf,
  processSteps,
} from "./automation.mjs";

test("a step's level comes from its field, or from how it's triggered", () => {
  assert.equal(levelOf({ trigger: "manual" }), "manual");
  assert.equal(levelOf({ trigger: "automatic" }), "automated");
  assert.equal(levelOf({ trigger: "manual", automation: "assisted" }), "assisted");
  assert.equal(levelOf({ trigger: "manual", automation: "nonsense" }), "manual");
});

test("a step's potential is never below where it is now", () => {
  assert.equal(potentialOf({ trigger: "manual" }), "manual");
  assert.equal(
    potentialOf({ trigger: "manual", automation_potential: "automated" }),
    "automated",
  );
  assert.equal(
    potentialOf({ trigger: "automatic", automation_potential: "assisted" }),
    "automated",
  );
});

test("scores weigh manual 0, AI-assisted half and automated in full", () => {
  const steps = [
    { trigger: "manual", automation_potential: "automated" },
    { trigger: "manual", automation: "assisted" },
    { trigger: "automatic" },
    { trigger: "manual", automation_potential: "assisted" },
    { trigger: "external" }, // a change in another tool: not counted
  ];
  assert.deepEqual(automationSummary(steps), {
    total: 4,
    counts: { manual: 2, assisted: 1, automated: 1 },
    left: 3,
    score: 38, // (0 + 0.5 + 1 + 0) / 4
    potential: 75, // (1 + 0.5 + 1 + 0.5) / 4
  });
  assert.deepEqual(automationSummary([]), {
    total: 0,
    counts: { manual: 0, assisted: 0, automated: 0 },
    left: 0,
    score: 0,
    potential: 0,
  });
});

test("the map filter picks out what's left to automate", () => {
  const manual = { trigger: "manual" };
  const assisted = { trigger: "manual", automation: "assisted" };
  const automated = { trigger: "automatic" };
  assert.deepEqual(
    [manual, assisted, automated].map((s) => matchesFilter(s, "left")),
    [true, true, false],
  );
  assert.deepEqual(
    [manual, assisted, automated].map((s) => matchesFilter(s, "automated")),
    [false, false, true],
  );
  assert.ok(matchesFilter(manual, "all"));
});

test("a process's steps include its subprocesses", () => {
  const lifecycle = {
    containers: [
      { transitions: [{ id: "a" }, { id: "b" }] },
      { transitions: [{ id: "c" }] },
      {},
    ],
  };
  assert.deepEqual(
    processSteps(lifecycle).map((s) => s.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(processSteps(null), []);
});
