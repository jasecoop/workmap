import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localMapper } from "./mapper-local.mjs";
import {
  harnessSources,
  localStation,
  onboardingMcpServer,
} from "./onboarding-mcp.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";

// The onboarding MCP handlers over the real local Mapping store, in
// a copy of the example company.
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "cs-onboarding-mcp-"));
  cpSync(new URL("../content/footwear-example/", import.meta.url), root, {
    recursive: true,
    filter: withoutLocalState,
  });
  writeFileSync(
    join(root, "company.md"),
    "---\nid: onb-mcp\ntitle: Onboarding MCP fixture\n---\n",
  );
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const call = async (operation, body) => {
    try {
      return localMapper(root, "onb-mcp", operation, body);
    } catch (e) {
      throw Object.assign(Error(e.message), { status: e.status });
    }
  };
  const station = {
    company: "onb-mcp",
    session: () => call("get"),
    packet: () => call("packet"),
    save: (revision, input) => call("save", { revision, input }),
    start: (revision) => call("start", { revision }),
    draft: (revision, run, draft) => call("draft", { revision, run, draft }),
    tools: async () => ({
      tools: [{ id: "hubspot", title: "HubSpot", resourceType: "tool" }],
    }),
  };
  return onboardingMcpServer(station, "http://127.0.0.1:5181", root).handlers;
}

test("only a local Workmap origin is accepted", () => {
  assert.throws(() => localStation("https://example.com", "x"), /local/);
  assert.throws(() => localStation("http://127.0.0.1:5181", ""), /company/);
  assert.equal(localStation("http://127.0.0.1:5181", "acme").company, "acme");
});

test("context shows the brief status, tools and the review link", async (t) => {
  const tools = setup(t);
  const context = await tools.get_onboarding_context();
  assert.equal(context.status, "empty");
  assert.deepEqual(context.tools, [
    { id: "hubspot", title: "HubSpot", kind: "tool" },
  ]);
  assert.equal(context.mapLink, "http://127.0.0.1:5181/?company=onb-mcp#/processes");
});

test("the brief saves with the person's tools as citable sources, and merges", async (t) => {
  const tools = setup(t);
  const first = await tools.save_business_brief({
    business: "We make and fit kitchens. A job goes quote, survey, build, fit, invoice.",
    questions: ["Which quotes haven't been followed up in a week?"],
    sources: [{ name: "HubSpot CRM", tool: "hubspot MCP" }],
  });
  assert.equal(first.status, "brief saved");
  assert.deepEqual(first.brief.sources, [
    { id: "harness-hubspot-crm", name: "HubSpot CRM", tool: "hubspot MCP" },
  ]);
  const second = await tools.save_business_brief({
    business: "Fitting is done by two subcontracted teams.",
    questions: [
      "which quotes haven't been followed up in a week?",
      "Which jobs are over budget?",
    ],
    sources: [{ name: "HubSpot CRM", tool: "hubspot MCP" }],
  });
  assert.match(second.brief.business, /kitchens[\s\S]*From onboarding:\nFitting/);
  assert.deepEqual(second.brief.questions, [
    "Which quotes haven't been followed up in a week?",
    "Which jobs are over budget?",
  ]);
  assert.equal(second.brief.sources.length, 1);
  await assert.rejects(
    tools.save_business_brief({ business: " ", questions: ["Q?"] }),
    /Describe the business/,
  );
});

test("mapping starts from the brief and lists existing definitions to read one by one", async (t) => {
  const tools = setup(t);
  await assert.rejects(tools.start_business_mapping(), /Describe the business/);
  await tools.save_business_brief({
    business: "We sell shoes online and in two shops.",
    questions: ["Which styles sell out fastest?"],
  });
  const packet = await tools.start_business_mapping();
  assert.ok(packet.run && packet.revision);
  assert.ok(packet.instructions.includes("Mapping"));
  assert.ok(packet.schema);
  assert.ok(packet.existing.length > 0);
  assert.equal(typeof packet.existing[0], "string");
  const raw = await tools.read_company_definition({ source: packet.existing[0] });
  assert.ok(raw.length > 0);
  await assert.rejects(
    tools.read_company_definition({ source: "nope.md" }),
    /No definition/,
  );
  // An invalid draft is refused with the reason, so the agent can fix it.
  await assert.rejects(
    tools.submit_business_mapper_draft({
      revision: packet.revision,
      run: packet.run,
      draft: { version: 1 },
    }),
    /summary|groups/,
  );
  assert.equal((await tools.get_onboarding_context()).status, "mapping run in progress");
});

test("harness sources get stable IDs and skip blanks and duplicates", () => {
  const added = harnessSources([], [
    { name: "Xero accounts", tool: "xero" },
    { name: "Xero  accounts", tool: "xero" },
    { name: "", tool: "x" },
  ]);
  assert.deepEqual(added.map((s) => s.id), ["harness-xero-accounts"]);
  assert.equal(added[0].kind, "mcp");
});
