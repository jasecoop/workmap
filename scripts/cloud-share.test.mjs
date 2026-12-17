import assert from "node:assert/strict";
import test from "node:test";
import { cloudAddress, cloudShare, cloudShareMiddleware } from "./cloud-share.mjs";

function call(middleware, { method = "GET", url, headers = {}, body }) {
  return new Promise((resolve) => {
    const listeners = {};
    const req = {
      method,
      url,
      headers: { host: "127.0.0.1:4791", ...headers },
      on: (event, fn) => (listeners[event] = fn),
      destroy() {},
    };
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      end(text) {
        resolve({ status: this.statusCode, body: JSON.parse(text) });
      },
    };
    middleware(req, res, () => resolve({ status: "next" }));
    if (method !== "GET") {
      listeners.data?.(body ?? "{}");
      listeners.end?.();
    }
  });
}

test("Workmap Cloud's address must be https (or this computer)", () => {
  assert.equal(cloudAddress({}), null);
  assert.equal(cloudAddress({ WORKMAP_CLOUD_URL: "https://cloud.example.com/" }), "https://cloud.example.com");
  assert.equal(cloudAddress({ WORKMAP_CLOUD_URL: "http://cloud.example.com" }), null);
  assert.equal(cloudAddress({ WORKMAP_CLOUD_URL: "http://localhost:8787" }), "http://localhost:8787");
  assert.equal(cloudAddress({ WORKMAP_CLOUD_URL: "not a url" }), null);
});

test("the share API is local and same-origin only", async () => {
  const calls = [];
  const share = { publish: async (root, workmap) => (calls.push([root, workmap]), { id: "x" }) };
  const middleware = cloudShareMiddleware((id) => `/folders/${id}`, share);
  assert.equal((await call(middleware, { url: "/api/brain" })).status, "next");
  assert.equal((await call(middleware, { url: "/api/share", headers: { host: "evil.test" } })).status, 403);
  const json = { "content-type": "application/json", origin: "http://127.0.0.1:4791" };
  assert.equal((await call(middleware, { method: "POST", url: "/api/share/publish", headers: { ...json, origin: "http://evil.test" } })).status, 403);
  const ok = await call(middleware, { method: "POST", url: "/api/share/publish", headers: json, body: JSON.stringify({ company: "co", workmap: "returns" }) });
  assert.deepEqual(ok, { status: 200, body: { id: "x" } });
  assert.deepEqual(calls, [["/folders/co", "returns"]]);
  assert.equal((await call(middleware, { method: "POST", url: "/api/share/nope", headers: json })).status, 404);
});

test("without Workmap Cloud, the switcher lists no cloud workspaces", async () => {
  assert.deepEqual(await cloudShare({ env: {} }).workspaces(), { cloud: null, signedIn: false, workspaces: [] });
  const signedOut = cloudShare({ env: { WORKMAP_CLOUD_URL: "https://cloud.example.com", WORKMAP_CREDENTIALS: "/nonexistent/credentials.json" } });
  assert.deepEqual(await signedOut.workspaces(), { cloud: "https://cloud.example.com", signedIn: false, workspaces: [] });
});
