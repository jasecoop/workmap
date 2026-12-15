import { test } from "node:test";
import assert from "node:assert/strict";
import { assignCodes, codesOf } from "./node-codes.mjs";

const map = (extra = {}) => ({
  id: "quote",
  title: "Quote",
  parent: null,
  object: "quote",
  state_property: "status",
  notes: "",
  states: [
    { value: "draft", label: "Draft", initial: true, terminal: false },
    { value: "sent", label: "Sent", initial: false, terminal: true },
  ],
  transitions: [
    { id: "write", title: "Write it", from: "draft", to: "sent", action: null, step: null, trigger: "manual", notes: "" },
  ],
  ...extra,
});

test("every node gets a letter and a number", () => {
  const coded = assignCodes(
    map({
      starts: [{ id: "ask", event: { kind: "manual" }, target: null }],
      decisions: [{ id: "big", at: "draft", question: "Over £5k?" }],
    }),
  );
  assert.deepEqual(coded.states.map((s) => s.code), ["S1", "S2"]);
  assert.equal(coded.transitions[0].code, "A1");
  assert.equal(coded.decisions[0].code, "D1");
  assert.equal(coded.starts[0].code, "T1");
  assert.deepEqual(coded.last_codes, { T: 1, S: 2, A: 1, D: 1 });
});

test("codes are kept, and a removed code is never handed out again", () => {
  const first = assignCodes(map());
  const removed = { ...first, transitions: [] };
  const added = assignCodes({
    ...removed,
    transitions: [{ ...map().transitions[0], id: "again" }],
  });
  assert.equal(added.transitions[0].code, "A2");
  assert.deepEqual(added.states.map((s) => s.code), ["S1", "S2"]);
});

test("a copied code is renumbered, the first keeps it", () => {
  const coded = assignCodes(
    map({
      transitions: [
        { ...map().transitions[0], code: "A3" },
        { ...map().transitions[0], id: "copy", code: "A3" },
        { ...map().transitions[0], id: "odd", code: "S9" },
      ],
    }),
  );
  assert.deepEqual(coded.transitions.map((t) => t.code), ["A3", "A4", "A5"]);
});

test("codes for display are keyed by map node id", () => {
  const codes = codesOf(map());
  assert.equal(codes.get("state:sent"), "S2");
  assert.equal(codes.get("transition:write"), "A1");
});
