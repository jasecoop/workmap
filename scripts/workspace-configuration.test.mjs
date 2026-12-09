import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { companyRoot, resolveCompanyRegistry } from "./companies.mjs";
import { setupAgent } from "./setup-agent.mjs";
import { listFiles } from "./workspace-files.mjs";
import { sourceRoot, compileBrain, readBrain } from "./compile-brain.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";

const starter = fileURLToPath(new URL("../_templates/company-agent/", import.meta.url));
function temporary(t) {
  const root = mkdtempSync(join(tmpdir(), "station-config-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test("installation registry resolves configured paths and rejects invalid entries", () => {
  const roots = resolveCompanyRegistry({ schema_version: 1, companies: { example: "../../business/" } }, new URL("file:///installation/app/config/companies.json"));
  assert.equal(roots.example, "/installation/business/");
  assert.ok(Object.isFrozen(roots));
  for (const value of [null, {}, { schema_version: 1, companies: [] },
    { schema_version: 1, companies: { bad: "https://example.com" } },
    { schema_version: 1, companies: { bad: "/tmp/business" } },
    { schema_version: 1, companies: { "../other": "../business/" } }]) {
    assert.throws(() => resolveCompanyRegistry(value, new URL("file:///app/config/companies.json")), /Invalid company registry/);
  }
  assert.equal(companyRoot("footwear-example"), fileURLToPath(new URL("../content/footwear-example/", import.meta.url)));
});

test("starter instructions contain no tenant identities or developer paths", () => {
  for (const path of listFiles(starter, ".")) {
    const raw = readFileSync(join(starter, path), "utf8");
    assert.doesNotMatch(raw, /ferry.yard|\/Users\/|\/home\//i, path);
  }
  assert.equal(readFileSync(join(starter, "CLAUDE.md"), "utf8"), "@AGENTS.md\n");
});

test("setup keeps identity in configuration and copies identical instructions for different companies", (t) => {
  for (const [id, title] of [["north", "North Workshop"], ["south", "South Studio"]]) {
    const root = temporary(t);
    const manifest = `---\nid: ${id}\ntitle: ${title}\nlayout_version: 2\n---\n`;
    writeFileSync(join(root, "config.md"), manifest);
    setupAgent(id, selected => { assert.equal(selected, id); return root; });
    for (const path of listFiles(starter, ".")) {
      if (path.endsWith("/config.md")) continue;
      assert.equal(readFileSync(join(root, path), "utf8"), readFileSync(join(starter, path), "utf8"), path);
    }
    assert.equal(readFileSync(join(root, "config.md"), "utf8"), manifest);
    assert.ok(existsSync(join(root, "AGENTS.md")));
    writeFileSync(join(root, "AGENTS.md"), "# Local authorised addition\n");
    setupAgent(id, () => root);
    assert.equal(readFileSync(join(root, "AGENTS.md"), "utf8"), "# Local authorised addition\n");
    assert.equal(readFileSync(join(root, "config.md"), "utf8"), manifest);
  }
});

test("generic instructions load configured identity and configuration changes invalidate context", (t) => {
  const root = temporary(t);
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  setupAgent("sample-studio", () => root);
  writeFileSync(join(root, "company.md"), "---\nid: sample-studio\ntitle: Sample Studio\n---\n");
  const before = compileBrain(root, join(root, ".control-station/generated/brain.json"));
  assert.equal(before.agent.company, "sample-studio");
  assert.equal(before.agent.name, "Sample Studio");
  writeFileSync(join(root, "company.md"), "---\nid: sample-studio\ntitle: Renamed Studio\n---\n");
  const renamed = readBrain(root);
  assert.equal(renamed.agent.name, "Renamed Studio");
  assert.notEqual(renamed.revision, before.revision);
  writeFileSync(join(root, "CONFIGURATION.md"), readFileSync(join(root, "CONFIGURATION.md"), "utf8") + "\nAdditional reviewed configuration rule.\n");
  assert.notEqual(readBrain(root).revision, renamed.revision);
});
