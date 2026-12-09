import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readBrain } from "./compile-brain.mjs";
import { saveDefinition } from "./write-brain.mjs";
import {
  localApps,
  moveActive,
  saveToolPicks,
  searchApps,
  toolId,
} from "../src/features/onboarding/onboarding-tools.ts";
import { withoutLocalState } from "./test-fixtures.mjs";

// Onboarding saves picked tools as plain tool files, through the same local
// save path the editor uses, against a fixture company.
test("saving onboarding tools is idempotent and writes plain tool files", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "cs-onboarding-tools-"));
  const company = join(root, "onb-fixture");
  cpSync(new URL("../content/footwear-example/", import.meta.url), company, {
    recursive: true, filter: withoutLocalState,
  });
  writeFileSync(
    join(company, "company.md"),
    "---\nid: onb-fixture\ntitle: Onboarding fixture\n---\n",
  );
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const api = {
    list: async () => ({ tools: readBrain(company).tools }),
    save: async (tool) =>
      saveDefinition(
        {
          revision: readBrain(company).revision,
          mode: "create",
          kind: "tool",
          id: tool.id,
          fields: {
            title: tool.title,
            summary: tool.summary,
            url: tool.url ?? "",
            resource_type: "tool",
          },
        },
        company,
      ),
  };
  const before = (await api.list()).tools.length;
  const picks = [
    { title: "Shopify", summary: "Online shop.", provider: "shopify" },
    { title: "Label printer", summary: "" },
  ];
  const first = await saveToolPicks(picks, "Ferry Yard", api);
  assert.equal(first.length, 2);
  assert.ok(first.every((p) => p.id && p.kind === "record"));
  const stored = (await api.list()).tools;
  assert.equal(stored.length, before + 2);
  const own = stored.find((t) => t.title === "Label printer");
  assert.equal(own.id, "label-printer");
  assert.equal(own.summary, "Used at Ferry Yard.");
  assert.ok(stored.some((t) => t.title === "Shopify"));

  // Running onboarding again, even from a fresh browser without saved IDs,
  // reuses the same entries.
  const again = await saveToolPicks(
    picks.map((p) => ({ ...p, title: p.title.toUpperCase() })),
    "Ferry Yard",
    api,
  );
  assert.deepEqual(
    again.map((p) => p.id),
    first.map((p) => p.id),
  );
  assert.equal((await api.list()).tools.length, before + 2);
});

test("tool IDs are readable and never collide", () => {
  assert.equal(toolId({ title: "Google Drive", summary: "" }, []), "google-drive");
  assert.equal(toolId({ title: "Xero", summary: "", provider: "xero" }, ["xero"]), "xero-2");
  assert.equal(toolId({ title: "123 Print", summary: "" }, []), "tool-123-print");
});

test("search falls back to the static app list when the catalogue is unavailable", async () => {
  const down = async () => {
    throw new Error("App connections are not configured yet.");
  };
  const found = await searchApps("gma", down);
  assert.deepEqual(
    found.map((a) => a.id),
    localApps("gma").map((a) => a.id),
  );
  assert.ok(found.some((a) => a.id === "gmail"));
  // Apps whose records onboarding knows are in the offline list too.
  assert.deepEqual(
    (await searchApps("xero", down)).map((a) => a.id),
    ["xero"],
  );
  assert.deepEqual(await searchApps("gma", async () => []), found);
  const live = [{ id: "hubspot", title: "HubSpot", summary: "", category: "CRM", url: "" }];
  assert.deepEqual(await searchApps("hub", async () => live), live);
});

test("arrow keys wrap through the results", () => {
  assert.equal(moveActive(0, 1, 3), 1);
  assert.equal(moveActive(2, 1, 3), 0);
  assert.equal(moveActive(0, -1, 3), 2);
  assert.equal(moveActive(0, 1, 0), -1);
});
