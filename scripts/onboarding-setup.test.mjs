import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

test("setup can put the workspace inside the app folder as business.md", (t) => {
  const { parent, registry } = setup(t);
  const appRoot = join(parent, "larkspur-ceramics-workmap");
  cpSync(join(import.meta.dirname, "../_templates"), join(appRoot, "_templates"), { recursive: true });
  const { id, root } = createCompany("Larkspur Ceramics", { appRoot, registry, folder: "business.md" });
  assert.equal(id, "larkspur-ceramics");
  assert.equal(root, join(appRoot, "business.md"));
  assert.deepEqual(JSON.parse(readFileSync(registry, "utf8")).companies, {
    "larkspur-ceramics": "./larkspur-ceramics-workmap/business.md/",
  });
  assert.throws(() => createCompany("Other", { appRoot, registry, folder: "../elsewhere" }), /inside/);
});

test("the command-line tools work on the new company without the app", async (t) => {
  const { parent, registry } = setup(t);
  const { id, root } = createCompany("Kiln Studio", { parent, registry });
  const context = await runTool(root, id, "get_onboarding_context");
  assert.equal(context.status, "empty");
  assert.deepEqual(context.tools, []);
  assert.equal(context.mapLink, "http://127.0.0.1:5181/?company=kiln-studio#/processes");
  const saved = await runTool(root, id, "save_business_brief", {
    business: "We throw and fire pottery and sell it at markets.",
    questions: ["Which pieces sell fastest?"],
  });
  assert.equal(saved.status, "brief saved");
  const guide = await runTool(root, id, "get_authoring_guide");
  assert.equal(guide.paths.process, "processes/<id>/process.md");
  await assert.rejects(runTool(root, id, "nope"), /Unknown tool/);
});
