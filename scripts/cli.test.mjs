import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/workmap.mjs", import.meta.url));
const run = (...args) =>
  spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });

test("check passes a valid folder and names it", () => {
  const result = run("check", fileURLToPath(new URL("../content/ferry-yard-footwear/", import.meta.url)));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^pass: \d+ records .* in Ferry Yard Footwear/);
});

test("check fails with a reason and a non-zero exit", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "workmap-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const result = run("check", join(dir, "missing"));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^fail: No folder at/);
  assert.equal(run("nonsense").status, 1);
  assert.match(run("help").stdout, /workmap check/);
});

test("link points a project at the folder's Workmaps, once", (t) => {
  const project = mkdtempSync(join(tmpdir(), "workmap-cli-"));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const folder = fileURLToPath(new URL("../content/ferry-yard-footwear/", import.meta.url));
  const first = run("link", project, "--folder", folder);
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /created: WORKMAP\.md/);
  const again = run("link", project, "--folder", folder);
  assert.match(again.stdout, /^Already linked/);
  assert.equal(run("link").status, 1);
});

test("init starts a Workmap folder from the starter, only where it's empty", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "workmap-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const folder = join(dir, "kestrel-studio");
  const made = run("init", folder, "--name", "Kestrel Studio");
  assert.equal(made.status, 0, made.stderr);
  assert.match(made.stdout, /^Created the Workmap folder "Kestrel Studio"/);
  for (const file of ["AGENTS.md", "WORKMAP.md", "config.md", "_shared/workmap/processes.md"])
    assert.ok(existsSync(join(folder, file)), file);
  assert.match(readFileSync(join(folder, "config.md"), "utf8"), /^title: "Kestrel Studio"$/m);
  assert.equal(run("check", folder).status, 0);
  // Named after the folder when no name is given; never over files.
  const plain = join(dir, "side-project");
  assert.equal(run("init", plain).status, 0);
  assert.match(readFileSync(join(plain, "config.md"), "utf8"), /^title: "side-project"$/m);
  writeFileSync(join(dir, "notes.txt"), "keep");
  const over = run("init", dir);
  assert.equal(over.status, 1);
  assert.match(over.stderr, /already a folder with files/);
  assert.equal(run("init").status, 1);
});
