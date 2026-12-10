import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { openFolder, probe } from "./onboarding-open.mjs";

test("nothing listening reads as down", async () => {
  assert.equal(await probe("acme", "http://127.0.0.1:9"), "down");
});

test("another app on the port is told apart from Workmap", async (t) => {
  const server = createServer((req, res) => {
    if (req.url.includes("company=known")) {
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ company: "known" }));
    }
    if (req.url.includes("company=new")) {
      res.statusCode = 400;
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ error: "Choose a registered company." }));
    }
    res.end("<html>someone else</html>");
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal(await probe("known", base), "ready");
  assert.equal(await probe("new", base), "unknown-company");
  assert.equal(await probe("other", base), "other");
});

test("an unknown folder or company is refused before anything starts", async () => {
  await assert.rejects(openFolder("no-such-company-here", { browser: false }), /registered company/);
  await assert.rejects(openFolder("/no/such/folder", { browser: false }), /No Business\.md folder/);
});
