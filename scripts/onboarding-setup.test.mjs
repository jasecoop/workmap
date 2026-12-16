import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { companyId, createCompany } from "./onboarding-setup.mjs";
import { runTool } from "./onboarding-cli.mjs";

// A new company beside a temporary registry, so the real one is untouched.
function setup(t) {
  const parent = mkdtempSync(join(tmpdir(), "cs-onboard-setup-"));
  const registry = join(parent, "companies.json");
  writeFileSync(registry, JSON.stringify({ schema_version: 1, companies: {} }));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  return { parent, registry };
}

test("business names become stable company IDs", () => {
  assert.equal(companyId("Larkspur Ceramics"), "larkspur-ceramics");
  assert.equal(companyId("  Café & Co. Ltd "), "cafe-co-ltd");
  assert.equal(companyId("3 Peaks"), "co-3-peaks");
  assert.throws(() => companyId("!!!"), /name/);
});

test("setup creates, registers and validates a company, once", (t) => {
  const { parent, registry } = setup(t);
  const { id, root } = createCompany("Larkspur Ceramics", { parent, registry });
  assert.equal(id, "larkspur-ceramics");
  assert.match(readFileSync(join(root, "config.md"), "utf8"), /^id: larkspur-ceramics$/m);
  assert.match(readFileSync(join(root, "config.md"), "utf8"), /^title: "Larkspur Ceramics"$/m);
  assert.deepEqual(JSON.parse(readFileSync(registry, "utf8")).companies, {
    "larkspur-ceramics": "./larkspur-ceramics/",
  });
  assert.throws(() => createCompany("Larkspur Ceramics", { parent, registry }), /already exists/);
});

test("with a folder, setup creates the business folder there, unregistered", (t) => {
  const { parent, registry } = setup(t);
  const folder = join(parent, "Documents", "larkspur-ceramics");
  const { id, root } = createCompany("Larkspur Ceramics", { registry, folder });
  assert.equal(id, "larkspur-ceramics");
  assert.equal(root, folder);
  assert.ok(existsSync(join(root, "AGENTS.md")));
  assert.ok(existsSync(join(root, "WORKMAP.md")));
  assert.ok(existsSync(join(root, ".workmap/views/business-map.json")));
  assert.ok(!existsSync(join(root, ".control-station")));
  assert.deepEqual(JSON.parse(readFileSync(registry, "utf8")).companies, {});
  assert.throws(() => createCompany("Larkspur Ceramics", { registry, folder }), /already a folder with files/);
  // An empty folder the person picked is fine.
  const empty = join(parent, "picked");
  mkdirSync(empty);
  assert.equal(createCompany("Kiln Studio", { registry, folder: empty }).root, empty);
});

test("the command-line tools work on the new company without the app", async (t) => {
  const { parent, registry } = setup(t);
  const { id, root } = createCompany("Kiln Studio", { parent, registry });
  const context = await runTool(root, id, "get_onboarding_context");
  assert.equal(context.status, "empty");
  assert.deepEqual(context.tools, []);
  assert.equal(context.mapLink, "http://127.0.0.1:4747/?company=kiln-studio#/processes");
  const saved = await runTool(root, id, "save_business_brief", {
    business: "We throw and fire pottery and sell it at markets.",
    questions: ["Which pieces sell fastest?"],
  });
  assert.equal(saved.status, "brief saved");
  const guide = await runTool(root, id, "get_authoring_guide");
  assert.equal(guide.paths.process, "processes/<id>/process.md");
  await assert.rejects(runTool(root, id, "nope"), /Unknown tool/);
});

test("the command-line tools find a folder by its path", async (t) => {
  const { parent, registry } = setup(t);
  const folder = join(parent, "kiln-studio");
  createCompany("Kiln Studio", { registry, folder });
  const { resolveFolder } = await import("./onboarding-folder.mjs");
  assert.deepEqual(await resolveFolder(folder), { id: "kiln-studio", root: folder });
  await assert.rejects(resolveFolder(join(parent, "missing")), /No Workmap folder/);
});
