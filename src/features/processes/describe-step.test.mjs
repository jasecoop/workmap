import assert from "node:assert/strict";
import test from "node:test";
import { applyDraft, cleanDraft, insertionFor } from "./describe-step.mjs";
import { detectAI, parseReply, promptFor } from "../../../scripts/describe-step.mjs";

const state = (value, x) => ({ value, label: value, initial: false, terminal: false, position: { x, y: 0 } });
const step = (id, from, to, x, extra = {}) => ({
  id, title: id, from, to, action: null, step: null, trigger: "manual", notes: "", position: { x, y: 0 }, ...extra,
});
const map = () => ({
  id: "c", title: "Returns", object: null, state_property: null, parent: null, notes: "",
  states: [state("Requested", 0), state("Checked", 384), state("Refunded", 768)],
  transitions: [step("check", "Requested", "Checked", 192), step("refund", "Checked", "Refunded", 576)],
});
const catalogue = { doers: ["jo", "support"], agents: ["agent.returns"], tools: ["gmail"], objects: ["return", "customer"], mapObject: "return" };
const raw = (steps, extra = {}) => ({ why: "", status_before: null, ...extra, steps });
const action = (title, extra = {}) => ({
  kind: "action", title, who: "human", by: "jo", agent: null, tools: [], inputs: [], outputs: [], instructions: "", status_after: null, ...extra,
});
let n = 0;
const makeId = () => `new-${++n}`;

test("where a new step goes: alone, after a status, before a status", () => {
  const c = map();
  assert.deepEqual(insertionFor(c, null), { from: null, to: null, needs: null, edge: null });
  assert.deepEqual(insertionFor(c, "refund:in"), { from: "Checked", to: null, needs: "after", edge: { id: "refund", side: "in" } });
  assert.deepEqual(insertionFor(c, "check:out"), { from: null, to: "Checked", needs: "before", edge: { id: "check", side: "out" } });
  assert.equal(insertionFor(c, "entry:start-1").edge, null);
});

test("the draft keeps only what the folder has", () => {
  const draft = cleanDraft(
    raw([
      action("Email the customer", { by: "nobody", tools: ["gmail", "slack"], inputs: ["customer", "ghost"], outputs: [{ object: "return", state: "x" }, { object: "customer", state: " Told " }] }),
    ]),
    catalogue,
  );
  const [s] = draft.steps;
  assert.equal(s.by, null);
  assert.deepEqual(s.tools, ["gmail"]);
  assert.deepEqual(s.inputs, ["customer"]);
  // The map's own object moves by its status, not as an output.
  assert.deepEqual(s.outputs, [{ object: "customer", state: "Told" }]);
  // A review can't come first: there's nothing for it to check.
  assert.equal(cleanDraft(raw([{ ...action("Approve"), kind: "review" }]), catalogue).steps[0].kind, "action");
});

test("on the line into a step: the new step comes first and the path joins up", () => {
  const c = map();
  const draft = cleanDraft(raw([action("Email the customer", { status_after: "Customer told", instructions: "Jo emails them." })]), catalogue);
  const { container, added } = applyDraft(c, draft, { insertion: insertionFor(c, "refund:in"), position: { x: 400, y: 0 }, makeId });
  const made = container.transitions.find((t) => t.id === added.transitions[0]);
  assert.equal(made.from, "Checked");
  assert.equal(made.to, "Customer told");
  assert.equal(made.by, "jo");
  assert.equal(made.description, "Jo emails them.");
  assert.equal(container.transitions.find((t) => t.id === "refund").from, "Customer told");
  assert.deepEqual(added.states, ["Customer told"]);
  // Steps to the right move over to make room.
  assert.ok(container.transitions.find((t) => t.id === "refund").position.x > 576);
  assert.equal(container.transitions.find((t) => t.id === "check").position.x, 192);
});

test("on the line out of a step: the step before leads into the new one", () => {
  const c = map();
  const draft = cleanDraft(raw([action("Photograph the item")], { status_before: "Received" }), catalogue);
  const { container, added } = applyDraft(c, draft, { insertion: insertionFor(c, "check:out"), position: { x: 300, y: 0 }, makeId });
  const made = container.transitions.find((t) => t.id === added.transitions[0]);
  assert.equal(container.transitions.find((t) => t.id === "check").to, "Received");
  assert.equal(made.from, "Received");
  assert.equal(made.to, "Checked");
});

test("an action and its review: the review comes straight after and carries on", () => {
  const c = map();
  const draft = cleanDraft(
    raw([action("Refund in full", { status_after: "Refund approved" }), { ...action("Sam approves the refund"), kind: "review", status_after: null }]),
    catalogue,
  );
  const { container, added } = applyDraft(c, draft, { insertion: insertionFor(c, "refund:in"), position: { x: 400, y: 0 }, makeId });
  const [a, r] = added.transitions.map((id) => container.transitions.find((t) => t.id === id));
  assert.equal(a.to, null);
  assert.equal(r.after, a.id);
  assert.deepEqual(r.review, {});
  assert.equal(r.to, "Refund approved");
  assert.equal(container.transitions.find((t) => t.id === "refund").from, "Refund approved");
});

test("a step placed on its own isn't joined and adds no status", () => {
  const c = map();
  const draft = cleanDraft(raw([action("Tidy the shelf", { status_after: "Tidy" })]), catalogue);
  const { container, added } = applyDraft(c, draft, { insertion: insertionFor(c, null), position: { x: 900, y: 300 }, makeId });
  const made = container.transitions.find((t) => t.id === added.transitions[0]);
  assert.equal(made.from, null);
  assert.equal(made.to, null);
  assert.deepEqual(added.states, []);
  assert.equal(container.states.length, 3);
});

test("a fixed list of statuses: a new name that isn't on it is left unjoined", () => {
  const c = map();
  const draft = cleanDraft(raw([action("Email the customer", { status_after: "Customer told" })]), catalogue);
  const { container, added } = applyDraft(c, draft, {
    insertion: insertionFor(c, "refund:in"), position: { x: 400, y: 0 }, makeId, allowed: ["Requested", "Checked", "Refunded"],
  });
  assert.equal(container.transitions.find((t) => t.id === added.transitions[0]).to, null);
  assert.deepEqual(added.states, []);
});

test("a status that would send the work back where it started isn't used", () => {
  const c = map();
  // "Refunded" is where the next step already leads: joining there would
  // make that step go nowhere.
  const draft = cleanDraft(raw([action("Email the customer", { status_after: "Refunded" })]), catalogue);
  const { container, added } = applyDraft(c, draft, { insertion: insertionFor(c, "refund:in"), position: { x: 400, y: 0 }, makeId });
  assert.equal(container.transitions.find((t) => t.id === "refund").from, "Checked");
  assert.equal(container.transitions.find((t) => t.id === added.transitions[0]).to, "Refunded");
  const back = cleanDraft(raw([action("Email the customer", { status_after: "Checked" })]), catalogue);
  const again = applyDraft(c, back, { insertion: insertionFor(c, "refund:in"), position: { x: 400, y: 0 }, makeId });
  assert.equal(again.container.transitions.find((t) => t.id === again.added.transitions[0]).to, null);
});

test("which AI answers: the one Workmap was started from, else what's installed", () => {
  const all = () => true;
  assert.equal(detectAI({ CLAUDECODE: "1" }, all).name, "Claude Code");
  assert.equal(detectAI({ CODEX_THREAD_ID: "x" }, all).name, "Codex");
  assert.equal(detectAI({ WORKMAP_AI: "codex", CLAUDECODE: "1" }, all).name, "Codex");
  assert.equal(detectAI({ WORKMAP_AI: "none" }, all), null);
  assert.equal(detectAI({}, (c) => c === "codex").name, "Codex");
  assert.equal(detectAI({}, () => false), null);
});

test("the reply: Claude Code's wrapper, plain JSON, or JSON in text", () => {
  const draft = { why: "x", steps: [] };
  assert.deepEqual(parseReply(JSON.stringify({ structured_output: draft, result: "" })), draft);
  assert.deepEqual(parseReply(JSON.stringify({ result: `Here:\n${JSON.stringify(draft)}` })), draft);
  assert.deepEqual(parseReply(JSON.stringify(draft)), draft);
  assert.equal(parseReply("no json here"), null);
});

test("the prompt says where the step goes and lists what the folder has", () => {
  const brain = {
    people: [{ id: "jo", title: "Jo Patel", role: "Support" }],
    groups: [{ id: "support", name: "Support" }],
    agents: [],
    tools: [{ id: "gmail", title: "Gmail" }],
    objects: [{ id: "customer", name: "Customer", properties: [] }],
  };
  const text = promptFor({ text: "@Jo Patel emails the customer", container: map(), insertion: insertionFor(map(), "refund:in"), brain });
  assert.match(text, /Between status "Checked" and the step "refund" \(which leads to "Refunded"\)/);
  assert.match(text, /It must not be "Checked" or "Refunded"/);
  assert.match(text, /- jo: Jo Patel \(Support\)/);
  assert.match(text, /- gmail: Gmail/);
  assert.match(text, /@Jo Patel emails the customer$/);
});
