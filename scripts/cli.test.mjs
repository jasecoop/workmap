import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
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
