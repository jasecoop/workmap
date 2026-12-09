import test from "node:test";
import assert from "node:assert/strict";
import { toolLogo } from "./tool-logo.mjs";

const request = (slug) =>
  new Request("https://station.example/api/tool-logo?slug=" + slug);
const svg =
  (headers = {}) =>
  async () =>
    new Response("<svg/>", {
      headers: { "content-type": "image/svg+xml", ...headers },
    });

test("serves an official logo", async () => {
  let asked;
  const r = await toolLogo(request("hubspot"), async (url, init) => {
    asked = url;
    return svg()(url, init);
  });
  assert.equal(asked, "https://logos.composio.dev/api/hubspot");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/svg+xml");
  assert.equal(await r.text(), "<svg/>");
});

test("treats Composio's placeholder as no logo", async () => {
  const r = await toolLogo(
    request("unknownapp"),
    svg({ "x-logo-fallback": "true" }),
  );
  assert.equal(r.status, 404);
});

test("rejects names outside the slug pattern and non-image answers", async () => {
  assert.equal((await toolLogo(request("../x"), svg())).status, 400);
  const html = async () =>
    new Response("<p>", { headers: { "content-type": "text/html" } });
  assert.equal((await toolLogo(request("gmail"), html)).status, 404);
});
