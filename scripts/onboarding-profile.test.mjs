import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EventEmitter } from "node:events";
import {
  cleanPatch,
  onboardingProfileMiddleware,
  readProfile,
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
  assert.throws(() => cleanPatch({ usingFor: "fun" }), /business or work/);
  assert.throws(() => cleanPatch({ email: "not-an-email" }), /valid email/);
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
