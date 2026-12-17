import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EventEmitter } from "node:events";
import {
  cleanMap,
  cleanPatch,
  onboardingProfileMiddleware,
  propertiesToRead,
  readProfile,
  saveInsight,
  saveSuggestedProperties,
  stepsToRead,
  updateProfile,
  waitForStatus,
} from "./onboarding-profile.mjs";

function folder(t) {
  const root = mkdtempSync(join(tmpdir(), "cs-profile-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test("patches keep known fields only, trimmed and checked", () => {
  const clean = cleanPatch({
    usingFor: "business",
    name: "  Larkspur Ceramics ",
    roles: ["Founder or owner", "", "Kitchen designer"],
    tools: [{ title: "HubSpot", app: "hubspot", connected: true }, { title: "" }],
    tasks: [{ title: "Send quotes", tools: ["HubSpot"], source: "tools" }],
    records: [{ name: " Quotes ", source: "website" }, { name: "" }, { name: "Jobs" }],
    secret: "dropped",
  });
  assert.deepEqual(clean, {
    usingFor: "business",
    name: "Larkspur Ceramics",
    roles: ["Founder or owner", "Kitchen designer"],
    tools: [{ title: "HubSpot", app: "hubspot", connected: true }],
    tasks: [{ title: "Send quotes", tools: ["HubSpot"], source: "tools" }],
    records: [{ name: "Quotes", source: "website" }, { name: "Jobs", source: "" }],
  });
  assert.throws(() => cleanPatch({ usingFor: "fun" }), /business, department, work, project/);
  assert.throws(() => cleanPatch({ email: "not-an-email" }), /valid email/);
  assert.deepEqual(cleanPatch({ session: " k7Qm2xVb9TfLr4Hn_ab-12 " }), { session: "k7Qm2xVb9TfLr4Hn_ab-12" });
  assert.throws(() => cleanPatch({ session: "not a session id" }), /Workmap prompt/);
  assert.throws(() => cleanPatch({ status: "done" }), /status is one of/);
});

test("the profile merges and its status only moves forward", (t) => {
  const root = folder(t);
  assert.equal(readProfile(root), null);
  updateProfile(root, { name: "Larkspur Ceramics", status: "in-workmap" });
  updateProfile(root, { email: "sam@larkspurceramics.example", status: "collecting" });
  const profile = readProfile(root);
  assert.equal(profile.name, "Larkspur Ceramics");
  assert.equal(profile.email, "sam@larkspurceramics.example");
  assert.equal(profile.status, "in-workmap");
});

test("waiting returns once the person presses Build, or times out", async (t) => {
  const root = folder(t);
  updateProfile(root, { status: "in-workmap" });
  const early = await waitForStatus(root, ["ready-to-build"], { timeoutMs: 30, everyMs: 10 });
  assert.equal(early.reached, false);
  setTimeout(() => updateProfile(root, { status: "ready-to-build" }), 20);
  const later = await waitForStatus(root, ["ready-to-build"], { timeoutMs: 2000, everyMs: 10 });
  assert.equal(later.reached, true);
});

function call(root, { method = "GET", body, host = "127.0.0.1:5181", origin } = {}) {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    Object.assign(req, {
      url: "/api/onboarding-profile?company=x",
      method,
      headers: { host, origin: origin ?? `http://${host}`, "content-type": "application/json" },
    });
    const res = {
      statusCode: 0,
      setHeader() {},
      end(text) {
        resolve({ status: this.statusCode, body: JSON.parse(text) });
      },
    };
    onboardingProfileMiddleware(req, res, () => resolve({ status: "next" }), () => root);
    if (method === "POST") {
      req.emit("data", Buffer.from(JSON.stringify(body)));
      req.emit("end");
    }
  });
}

test("the page can add the email and hand over, nothing more", async (t) => {
  const root = folder(t);
  updateProfile(root, { name: "Larkspur Ceramics" });
  const saved = await call(root, {
    method: "POST",
    body: { email: "sam@larkspurceramics.example", status: "ready-to-build", name: "Hacked", tasks: [] },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.email, "sam@larkspurceramics.example");
  assert.equal(saved.body.status, "ready-to-build");
  assert.equal(saved.body.name, "Larkspur Ceramics");
  const built = await call(root, { method: "POST", body: { status: "built" } });
  assert.equal(built.body.status, "ready-to-build");
  assert.equal((await call(root)).body.name, "Larkspur Ceramics");
  assert.equal((await call(root, { host: "evil.example" })).status, 403);
  assert.equal((await call(root, { method: "POST", body: {}, origin: "http://evil.example" })).status, 403);
});

test("the page's map is cleaned, and Claude Code replies to each described step", async (t) => {
  const root = folder(t);
  const map = cleanMap({
    flow: [
      { id: "s1", title: " Buy ingredients ", owners: ["Office", ""], answer: "Order from the mill.", revision: 1, followUps: [] },
      { id: "bad id", title: "Dropped" },
      { id: "s2", title: "Bake bread", revision: -3 },
    ],
    departments: ["Office", "Kitchen"],
    otherProcesses: [{ title: "Hire a baker", ticked: true }, { title: "" }],
  });
  assert.deepEqual(map.flow.map((s) => [s.id, s.title, s.revision]), [
    ["s1", "Buy ingredients", 1],
    ["s2", "Bake bread", 0],
  ]);
  assert.deepEqual(map.flow[0].owners, ["Office"]);
  assert.deepEqual(map.otherProcesses, [{ title: "Hire a baker", ticked: true }]);

  updateProfile(root, { map });
  // The new step (for an opening question) and the described one.
  assert.deepEqual(stepsToRead(readProfile(root)).map((s) => s.stepId), ["s1", "s2"]);
  // Claude Code is told about it without waiting for Build.
  const waited = await waitForStatus(root, ["ready-to-build"], { timeoutMs: 50, everyMs: 10, steps: true });
  assert.equal(waited.reached, false);
  assert.equal(waited.toRead[0].answer, "Order from the mill.");
  assert.equal(waited.toRead[1].answer, "");

  assert.throws(() => saveInsight(root, "s9", { revision: 1, confidence: 2 }), /No step s9/);
  assert.throws(() => saveInsight(root, "s1", { revision: 1, confidence: 7 }), /confidence is 0 to 4/);
  const saved = saveInsight(root, "s1", {
    revision: 1,
    confidence: 3,
    inside: [{ title: "Check stock", who: "Office" }, { title: "" }],
    followUp: { question: "Which day do you order?", options: ["Monday", "Friday"] },
  });
  assert.deepEqual(saved.inside, [{ title: "Check stock", who: "Office", tools: [] }]);
  saveInsight(root, "s2", { revision: 0, confidence: 1, question: "Who starts the dough?" });
  assert.deepEqual(stepsToRead(readProfile(root)), []);
  // A newer description is to read again.
  updateProfile(root, { map: { ...map, flow: [{ ...map.flow[0], answer: "More detail.", revision: 2 }] } });
  assert.deepEqual(stepsToRead(readProfile(root)).map((s) => s.revision), [2]);
});

test("a parked step keeps its state; checking records asks Claude Code for properties", async (t) => {
  const root = folder(t);
  const map = cleanMap({
    flow: [
      { id: "s1", title: "Buy ingredients", parked: "later" },
      { id: "s2", title: "Bake bread", parked: "lost" },
    ],
    properties: {
      records: [{ name: "Order", properties: [{ id: "p1", name: " Total ", type: "Money", source: "Square" }, { name: "" }] }],
      unplaced: [{ id: "BAD ID", name: "Allergens" }],
    },
  });
  assert.equal(map.flow[0].parked, "later");
  assert.equal("parked" in map.flow[1], false);
  assert.deepEqual(map.properties.records[0].properties, [{ id: "p1", name: "Total", type: "Money", source: "Square" }]);
  assert.equal(map.properties.unplaced[0].id, "p1");

  // As soon as they're in Workmap, Claude Code reads the records it found.
  updateProfile(root, {
    status: "in-workmap",
    tools: [{ title: "Square" }],
    records: [{ name: "Order" }],
    map: { flow: [] },
    insights: {},
  });
  assert.deepEqual(propertiesToRead(readProfile(root)), { records: ["Order"], tools: ["Square"] });
  const waited = await waitForStatus(root, ["ready-to-build"], { timeoutMs: 50, everyMs: 10, steps: true });
  assert.deepEqual(waited.readProperties.records, ["Order"]);

  saveSuggestedProperties(root, { records: [{ name: "Order", properties: [{ id: "p1", name: "Total" }] }] });
  assert.equal(propertiesToRead(readProfile(root)), undefined);
  assert.equal(readProfile(root).suggestedProperties.records[0].properties[0].name, "Total");

  // A record found later waits for Check your records, then is read and added.
  updateProfile(root, { records: [{ name: "Order" }, { name: "Invoice" }] });
  assert.equal(propertiesToRead(readProfile(root)), undefined);
  updateProfile(root, { status: "checking-records" });
  assert.deepEqual(propertiesToRead(readProfile(root)).records, ["Invoice"]);
  saveSuggestedProperties(root, {
    records: [{ name: "Invoice", properties: [{ id: "p1", name: "Due date" }] }],
    unplaced: [{ id: "p2", name: "Notes" }],
  });
  const saved = readProfile(root).suggestedProperties;
  assert.deepEqual(saved.records.map((r) => r.name), ["Order", "Invoice"]);
  assert.equal(saved.unplaced[0].name, "Notes");
  const ids = [...saved.records.flatMap((r) => r.properties), ...saved.unplaced].map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  // A guess is flagged; the old "Suggested" source counts as one too.
  const guesses = saveSuggestedProperties(root, {
    records: [
      {
        name: "Customer",
        properties: [
          { id: "g1", name: "Email", source: "Shopify", guessed: true },
          { id: "g2", name: "Phone", source: "Suggested" },
          { id: "g3", name: "Name", source: "Shopify" },
        ],
      },
    ],
  }).records.at(-1).properties;
  assert.deepEqual(guesses.map((p) => p.guessed === true), [true, true, false]);
  assert.equal(propertiesToRead(readProfile(root)), undefined);
  // The status still moves only forward.
  updateProfile(root, { status: "in-workmap" });
  assert.equal(readProfile(root).status, "checking-records");
});
