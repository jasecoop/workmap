// The `npx workmap <folder>` runtime, against a temporary copy of an example.
import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withoutLocalState } from "./test-fixtures.mjs";

const base = mkdtempSync(join(tmpdir(), "workmap-server-"));
const folder = join(base, "ferry");
cpSync(new URL("../content/ferry-yard-footwear/", import.meta.url), folder, {
  recursive: true,
  filter: withoutLocalState,
});
const app = join(base, "app");
mkdirSync(app);
writeFileSync(join(app, "index.html"), "<!doctype html><title>Workmap</title>");
// The registry reads the folder when it loads, so set it first.
process.env.WORKMAP_FOLDER = folder;
const { startServer, staticFile, isSourceChange } = await import("./server.mjs");
test.after(() => rmSync(base, { recursive: true, force: true }));

function events(url, count) {
  const seen = [];
  const controller = new AbortController();
  const done = fetch(url + "api/events", { signal: controller.signal }).then(
    async (response) => {
      const decoder = new TextDecoder();
      let text = "";
      for await (const chunk of response.body) {
        text += decoder.decode(chunk);
        for (const match of text.matchAll(/event: (\w+)\ndata: (.*)\n\n/g))
          if (!seen.some((s) => s.at === match.index))
            seen.push({ at: match.index, event: match[1], data: JSON.parse(match[2]) });
        if (seen.length >= count) break;
      }
      controller.abort();
      return seen;
    },
  );
  return done;
}

test("serves one folder as the only company, with the app and its file API", async (t) => {
  const running = await startServer({ port: 0, app });
  t.after(() => running.close());
  assert.equal(running.name, "Ferry Yard Footwear");
  const companies = await (await fetch(running.url + "api/companies")).json();
  assert.deepEqual(companies, [{ id: "ferry-yard-footwear", name: "Ferry Yard Footwear" }]);
  const snapshot = await (
    await fetch(running.url + "api/brain/snapshot?company=ferry-yard-footwear")
  ).json();
  assert.equal(snapshot.company, "ferry-yard-footwear");
  assert.equal(snapshot.people.length, 3);
  const page = await fetch(running.url);
  assert.match(page.headers.get("content-type"), /text\/html/);
  assert.match(await page.text(), /Workmap/);
  assert.equal((await fetch(running.url + "missing.js")).status, 404);
});

test("a changed file reloads open pages, and a broken one says why", async (t) => {
  const running = await startServer({ port: 0, app });
  t.after(() => running.close());
  const file = join(folder, "people/mara-finch.md");
  const original = readFileSync(file, "utf8");
  const received = events(running.url, 3);
  await new Promise((r) => setTimeout(r, 200));
  writeFileSync(file, original.replace("Mara Finch", "Mara Finch-Reed"));
  await new Promise((r) => setTimeout(r, 600));
  writeFileSync(file, original.replace(/^---\n/, "---\nbroken: [\n"));
  await new Promise((r) => setTimeout(r, 600));
  writeFileSync(file, original);
  const [reload, problem, recovered] = await received;
  assert.equal(reload.event, "reload");
  assert.equal(problem.event, "problem");
  assert.match(problem.data.message, /people\/mara-finch\.md/);
  assert.equal(recovered.event, "reload");
});

test("only built files are served, and only source files trigger a reload", () => {
  assert.equal(staticFile(app, "/../../etc/passwd"), null);
  assert.equal(staticFile(app, "/%2e%2e/%2e%2e/etc/passwd"), null);
  assert.equal(staticFile(app, "/"), join(app, "index.html"));
  assert.ok(isSourceChange(folder, join(folder, "processes/returns/process.md")));
  assert.ok(!isSourceChange(folder, join(folder, ".workmap/generated/brain.json")));
  assert.ok(!isSourceChange(folder, join(folder, ".workmap/onboarding/profile.json")));
  assert.ok(!isSourceChange(folder, join(folder, ".control-station/generated/brain.json")));
  assert.ok(!isSourceChange(folder, join(folder, ".git/HEAD.md")));
  assert.ok(!isSourceChange(folder, join(folder, "notes.txt")));
});
