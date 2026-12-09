import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readBrain, sourceRoot } from "./compile-brain.mjs";
import { saveDefinition } from "./write-brain.mjs";
import { definitionPacket } from "./workspace-files.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), "ctrlstn-agents-"));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const fields = { title: "Brief reviewer", summary: "Review briefs against the task", body: "## Inputs\nRead the task brief.\n\n## Process\nReview the evidence.\n\n## Outputs\nWrite the review.\n\n## Check\nExplain unresolved issues.", group: "sales", processes: ["returns"], tools: [] };
function save(root, request) { return saveDefinition({ revision: readBrain(root).revision, mode: "create", kind: "agent", id: "agent.reviewer", fields, ...request }, root); }
test("agent profiles are company-scoped definitions with departments, process references and editable instructions", (t) => {
  const root = workspace(t);
  save(root, {});
  const brain = readBrain(root), agent = brain.agents.find((a) => a.id === "agent.reviewer");
  assert.equal(agent.group, "sales"); assert.equal(agent.origin, "user"); assert.equal(agent.status, "draft");
  assert.match(agent.source, /^_shared\/agents\/profiles\//);
  assert.match(definitionPacket(root, brain, agent.id), /returns/);
  save(root, { mode: "edit", fields: { title: "Evidence reviewer", group: null, owner: "Team owner", status: "active" } });
  assert.equal(readBrain(root).agents[0].group, null);
  assert.equal(readBrain(root).agents[0].status, "active");
  assert.equal(readBrain(root).agents[0].body, fields.body);
  save(root, { mode: "edit", fields: { status: "archived" } });
  assert.equal(readBrain(root).agents[0].status, "archived");
});
test("invalid departments, references, missing instructions and stale updates preserve canonical profiles", (t) => {
  const root = workspace(t);
  for (const invalid of [{ group: "other-company" }, { processes: ["missing"] }, { tools: ["missing"] }, { body: "" }, { status: "active", owner: null }]) assert.throws(() => save(root, { fields: { ...fields, ...invalid } }));
  assert.equal(readBrain(root).agents.length, 0);
  const old = readBrain(root).revision;
  save(root, {});
  const path = join(root, "_shared/agents/profiles/agent.reviewer.md"), raw = readFileSync(path, "utf8");
  assert.throws(() => save(root, { mode: "edit", revision: old, fields: { title: "Stale" } }), /changed/);
  assert.equal(readFileSync(path, "utf8"), raw);
  assert.throws(() => save(root, { id: "../escape" }), /stable ID/);
});
test("system-created profiles stay drafts and historical charter prose is not treated as configured agents", (t) => {
  const root = workspace(t);
  mkdirSync(join(root, "_shared/agents"), { recursive: true });
  writeFileSync(join(root, "_shared/agents/Proposed Roles.md"), "# Historical proposals\nNot a configured agent.");
  save(root, { origin: "system", fields: { ...fields, status: "active", owner: "Owner" } });
  assert.equal(readBrain(root).agents.length, 1);
  assert.equal(readBrain(root).agents[0].status, "draft");
  assert.equal(readBrain(root).agents[0].origin, "system");
});
