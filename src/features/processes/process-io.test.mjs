import test from "node:test";
import assert from "node:assert/strict";
import { processIO } from "./process-io.mjs";

const container = (fields) => ({
  id: "main",
  parent: null,
  object: "order",
  states: [
    { value: "ready", label: "Ready", initial: true, terminal: false },
    { value: "picked", label: "Picked", initial: false, terminal: false },
    { value: "packed", label: "Packed", initial: false, terminal: true },
  ],
  transitions: [],
  ...fields,
});

const pack = {
  id: "pack",
  lifecycle: {
    containers: [
      container({
        starts: [
          { id: "s1", event: { kind: "manual", who: [{ group: "workshop" }, { name: "A walk-in" }] } },
          { id: "s2", event: { kind: "process", process: "make", signal: "completed" } },
        ],
      }),
    ],
  },
};
const make = { id: "make", lifecycle: { containers: [container({})] } };
const deliver = {
  id: "deliver",
  lifecycle: {
    containers: [
      container({ starts: [{ id: "s", event: { kind: "process", process: "pack", signal: "completed" } }] }),
    ],
  },
};
const returns = { id: "returns", lifecycle: { containers: [container({})] } };
const main = {
  id: "main-map",
  lifecycle: {
    containers: [
      container({
        object: null,
        references: [
          { id: "r-pack", process: "pack" },
          { id: "r-returns", process: "returns" },
        ],
        handoffs: [{ id: "h", title: "", from: "r-pack", to: "r-returns", kind: "handoff", object: null, notes: "" }],
      }),
    ],
  },
};
const all = [pack, make, deliver, returns, main];

test("starts with the object in its first state, from whoever starts it", () => {
  const io = processIO(pack, all);
  assert.equal(io.object, "order");
  assert.equal(io.start, "Ready");
  assert.deepEqual(io.from, [
    { kind: "department", id: "workshop" },
    { kind: "name", label: "A walk-in" },
  ]);
});

test("ends with the object in its end states", () => {
  assert.deepEqual(processIO(pack, all).ends, ["Packed"]);
});

test("comes from the Workmap whose finish starts it", () => {
  assert.deepEqual(processIO(pack, all).comesFrom, ["make"]);
});

test("goes to Workmaps it starts and ones it hands over to on a map", () => {
  assert.deepEqual(processIO(pack, all).goesTo, ["deliver", "returns"]);
  assert.deepEqual(processIO(returns, all).comesFrom, ["pack"]);
});

test("a Workmap without a map has nothing to read", () => {
  assert.equal(processIO({ id: "x", lifecycle: null }, all), null);
});
