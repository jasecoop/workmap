import assert from "node:assert/strict";
import test from "node:test";
import { setupCard } from "./setup-card.ts";

const empty = { business: "", questions: [] };
const card = (patch = {}) =>
  setupCard({ brief: empty, tools: [], dismissed: false, step: null, ...patch });

test("a company with no brief and no tools sees the card", () => {
  assert.deepEqual(card(), { resume: null });
});

test("the card disappears once a brief or tools exist", () => {
  assert.equal(card({ brief: { business: "We make boots.", questions: [] } }), null);
  assert.equal(card({ brief: { business: " ", questions: ["Who buys?"] } }), null);
  assert.equal(card({ tools: [{ id: "tool.gmail" }] }), null);
});

test("a dismissed card stays hidden", () => {
  assert.equal(card({ dismissed: true }), null);
});

test("without knowing the brief or tools, the card stays hidden", () => {
  assert.equal(card({ brief: null }), null);
  assert.equal(card({ tools: null }), null);
});

test("the card names the step to resume from", () => {
  assert.deepEqual(card({ step: "tasks" }), { resume: "Your tasks" });
  assert.deepEqual(card({ step: "records" }), { resume: "Important records" });
  assert.deepEqual(card({ step: "link:customers-orders" }), {
    resume: "How things connect",
  });
  assert.deepEqual(card({ step: "who:send-invoices" }), {
    resume: "How things connect",
  });
  assert.deepEqual(card({ step: "email" }), { resume: null });
  assert.deepEqual(card({ step: "learnt" }), { resume: null });
  assert.deepEqual(card({ step: "done" }), { resume: null });
});
