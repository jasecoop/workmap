import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCompany } from "./onboarding-setup.mjs";
import { exportCompany, importCompany } from "./onboarding-transfer.mjs";
import { runTool } from "./onboarding-cli.mjs";

// Two "machines": where the agent built it, and the person's computer.
function machine(t, name) {
  const parent = mkdtempSync(join(tmpdir(), `cs-${name}-`));
  const registry = join(parent, "companies.json");
  writeFileSync(registry, JSON.stringify({ schema_version: 1, companies: {} }));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  return { parent, registry };
}

test("a workspace built in one place opens on another computer", async (t) => {
  const cloud = machine(t, "cloud");
  const mac = machine(t, "mac");
  const { id, root } = createCompany("Wonderbly", cloud);
  await runTool(root, id, "save_business_brief", {
    business: "Personalised children's books, made to order.",
    questions: ["Which books sell best this month?"],
  });
  const { file } = exportCompany(root, join(cloud.parent, "wonderbly.tar.gz"));

  const imported = importCompany(file, mac);
  assert.equal(imported.id, "wonderbly");
  assert.equal(imported.root, join(mac.parent, "wonderbly"));
  assert.deepEqual(JSON.parse(readFileSync(mac.registry, "utf8")).companies, {
    wonderbly: "./wonderbly/",
  });
  // The brief came across, and the agent entry files are installed.
  const context = await runTool(imported.root, "wonderbly", "get_onboarding_context");
  assert.equal(context.status, "brief saved");
  assert.ok(existsSync(join(imported.root, "AGENTS.md")));
  assert.deepEqual(readdirSync(mac.parent).filter((f) => f.startsWith(".cs-import-")), []);

  assert.throws(() => importCompany(file, mac), /already here/);
});

test("an import can land in business.md inside the app folder", (t) => {
  const cloud = machine(t, "cloud");
  const mac = machine(t, "mac");
  const { root } = createCompany("Wonderbly", cloud);
  const { file } = exportCompany(root, join(cloud.parent, "wonderbly.tar.gz"));
  const appRoot = join(mac.parent, "wonderbly-workmap");
  mkdirSync(appRoot);
  const imported = importCompany(file, { appRoot, registry: mac.registry, folder: "business.md" });
  assert.equal(imported.root, join(appRoot, "business.md"));
  assert.ok(existsSync(join(imported.root, "config.md")));
  assert.deepEqual(readdirSync(appRoot).filter((f) => f.startsWith(".cs-import-")), []);
  assert.throws(() => importCompany(file, { appRoot, registry: mac.registry, folder: "../x" }), /inside/);
});

test("other files are refused", (t) => {
  const mac = machine(t, "mac");
  assert.throws(() => importCompany(join(mac.parent, "missing.tar.gz"), mac), /Can't find/);
  const junk = join(mac.parent, "junk");
  mkdirSync(junk);
  writeFileSync(join(junk, "notes.md"), "hello");
  execFileSync("tar", ["-czf", join(mac.parent, "junk.tar.gz"), "-C", mac.parent, "junk"]);
  assert.throws(() => importCompany(join(mac.parent, "junk.tar.gz"), mac), /isn't a Business\.md workspace/);
  assert.deepEqual(readdirSync(mac.parent).filter((f) => f.startsWith(".cs-import-")), []);
});
