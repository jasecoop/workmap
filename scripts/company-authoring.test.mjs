import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { allowedPath, authoringGuide, saveCompanyFiles } from "./company-authoring.mjs";

// A new company from the starter template.
function company(t) {
  const root = mkdtempSync(join(tmpdir(), "cs-authoring-test-"));
  cpSync(new URL("../_templates/company-agent/", import.meta.url), root, { recursive: true });
  writeFileSync(
    join(root, "config.md"),
    "---\nid: authoring-test\ntitle: Authoring test\nlayout_version: 2\nsettings:\n  locale: null\n  timezone: null\n  application_root: null\n---\n",
  );
  mkdirSync(join(root, "_tools"), { recursive: true });
  writeFileSync(join(root, "_tools/agent.mjs"), "// company-bound agent entry\n");
  // A published department, as publish_business_map would write.
  writeFileSync(
    join(root, "processes/departments/finance.md"),
    "---\nschema_version: 1\nid: finance\nkind: group\ntitle: Finance\nsummary: Invoices and payments.\nstatus: draft\nowner: null\nupdated: 2026-12-02\nsources: []\ncolor: \"#4f7fa8\"\ntint: \"#eef4fa\"\n---\nInvoices and payments.\n",
  );
  mkdirSync(join(root, ".workmap/views"), { recursive: true });
  writeFileSync(
    join(root, ".workmap/views/business-map.json"),
    '{"groups":{"finance":{"width":540,"height":410,"position":{"x":0,"y":0}}},"objects":{}}',
  );
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const fill = (skeleton, values) =>
  Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`<${k}>`, v), skeleton);
const today = "2026-12-02";

test("only process, people and tool records can be written", (t) => {
  const root = company(t);
  for (const ok of [
    "processes/fit-kitchen/process.md",
    "people/dan.md",
    "resources/tools/xero.md",
    "memory/knowledge/about-larkspur-ceramics.md",
    "intelligence/sources/customer.md",
  ])
    assert.ok(allowedPath(root, ok), ok);
  for (const bad of [
    "processes/objects/process.md",
    "processes/departments/sales.md",
    "config.md",
    "../escape.md",
    "processes/Fit/process.md",
    "resources/tools/../../config.md",
    "memory/projects/secret.md",
    "intelligence/README.md",
  ])
    assert.ok(!allowedPath(root, bad), bad);
});

test("the guide's skeletons compile and existing IDs are listed", (t) => {
  const root = company(t);
  const guide = authoringGuide(root);
  assert.equal(guide.paths.tool, "resources/tools/<id>.md");
  assert.ok(guide.processSchema.includes("lifecycle"));
  const tool = fill(guide.skeleton.tool, {
    "tool-id": "xero",
    "Tool name": "Xero",
    "what the business uses it for": "Invoices and payments.",
    "YYYY-MM-DD": today,
    "https://… or empty": "https://www.xero.com",
    "Which records live here and who uses it.": "Jo sends invoices here.",
  });
  const person = fill(guide.skeleton.person, {
    "person-id": "jo",
    Name: "Jo",
    "role in one line": "Runs invoicing.",
    "YYYY-MM-DD": today,
    "department-id": "finance",
    Role: "Finance",
    "What they do.": "Sends deposit and final invoices.",
  });
  const process = fill(guide.skeleton.process, {
    "process-id": "get-paid",
    Title: "Get paid",
    "one sentence": "From final invoice to the balance paid.",
    "YYYY-MM-DD": today,
    "department-id": "null",
    "object-id or null": "null",
    "property-id or null": "null",
    "why this process exists": "Cash in on time.",
    "what goes wrong and what happens then": "Snags delay payment.",
    "open questions": "Is the deposit a separate invoice?",
    "what starts it": "Fitting is complete.",
    "Plain description of how the work is done.": "Jo invoices; the customer pays.",
  }).replace("tools: []", "tools:\n  - xero").replace("people: []", "people:\n  - jo");
  const saved = saveCompanyFiles(root, [
    { path: "resources/tools/xero.md", markdown: tool },
    { path: "people/jo.md", markdown: person },
    { path: "processes/get-paid/process.md", markdown: process },
  ]);
  assert.equal(saved.length, 3);
  const after = authoringGuide(root).existing;
  assert.deepEqual(after.processes.map((p) => p.id), ["get-paid"]);
  assert.deepEqual(after.people.map((p) => p.id), ["jo"]);
  assert.deepEqual(after.tools.map((p) => p.id), ["xero"]);
});

test("an invalid set writes nothing and returns the compiler's reason", (t) => {
  const root = company(t);
  const guide = authoringGuide(root);
  const bad = fill(guide.skeleton.person, {
    "person-id": "dan",
    Name: "Dan",
    "role in one line": "Fitter.",
    "YYYY-MM-DD": today,
    "department-id": "fitting", // no such department
    Role: "Fitter",
    "What they do.": "Fits kitchens.",
  });
  assert.throws(() => saveCompanyFiles(root, [{ path: "people/dan.md", markdown: bad }]), /people\/dan\.md/);
  assert.ok(!existsSync(join(root, "people/dan.md")));
});

test("existing files are replaced only on request", (t) => {
  const root = company(t);
  const tool = (summary) =>
    fill(authoringGuide(root).skeleton.tool, {
      "tool-id": "sheet",
      "Tool name": "Job schedule",
      "what the business uses it for": summary,
      "YYYY-MM-DD": today,
      "https://… or empty": "",
      "Which records live here and who uses it.": "Fit bookings.",
    });
  saveCompanyFiles(root, [{ path: "resources/tools/sheet.md", markdown: tool("First.") }]);
  assert.throws(
    () => saveCompanyFiles(root, [{ path: "resources/tools/sheet.md", markdown: tool("Second.") }]),
    /already exists/,
  );
  saveCompanyFiles(root, [{ path: "resources/tools/sheet.md", markdown: tool("Second.") }], { replace: true });
  assert.match(readFileSync(join(root, "resources/tools/sheet.md"), "utf8"), /Second\./);
});

test("the company map skeleton places processes and hands off between them", (t) => {
  const root = company(t);
  const guide = authoringGuide(root);
  const process = (id, title) =>
    fill(guide.skeleton.process, {
      "process-id": id,
      Title: title,
      "one sentence": title + ".",
      "YYYY-MM-DD": today,
      "department-id": "finance",
      "object-id or null": "null",
      "property-id or null": "null",
      "why this process exists": "x",
      "what goes wrong and what happens then": "x",
      "open questions": "x",
      "what starts it": "x",
      "Plain description of how the work is done.": "x",
    }).replace(/^sipoc:[\s\S]*?customers: \[\]\n/m, guide.skeleton.sipocExample + "\n");
  const map = guide.skeleton.companyMap
    .replaceAll("<Company name>", "Larkspur Ceramics")
    .replace("<how the main processes connect>", "From enquiry to payment.")
    .replace("<YYYY-MM-DD>", today)
    .replace(
      /references:[\s\S]*?notes: ""\n---/,
      `references:
        - id: win
          process: win-a-job
          position: { x: 0, y: 0 }
        - id: paid
          process: get-paid
          position: { x: 640, y: 0 }
      handoffs:
        - id: won
          title: Accepted job
          from: reference:win
          to: reference:paid
          kind: handoff
          object: null
          notes: ""
---`,
    )
    .replace("<One paragraph on how the processes fit together.>", "Win, then get paid.");
  saveCompanyFiles(root, [
    { path: "processes/win-a-job/process.md", markdown: process("win-a-job", "Win a job") },
    { path: "processes/get-paid/process.md", markdown: process("get-paid", "Get paid") },
    { path: "processes/company-map/process.md", markdown: map },
  ]);
  const roles = authoringGuide(root).existing.processes.map((p) => p.id).sort();
  assert.deepEqual(roles, ["get-paid", "process.company-map", "win-a-job"]);
});

test("a folder made before the rename still gives its own handbook", (t) => {
  const root = company(t);
  renameSync(join(root, "_shared/workmap"), join(root, "_shared/business-md"));
  writeFileSync(join(root, "_shared/business-md/processes.md"), "# This folder's own modelling guide\n");
  assert.equal(authoringGuide(root).processModelling, "# This folder's own modelling guide\n");
});
