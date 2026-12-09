import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localMapper } from "./mapper-local.mjs";
import {
  mergeBrief,
  saveBrief,
} from "../src/features/onboarding/onboarding-brief.ts";
import {
  emptyAnswers,
  mapperBrief,
} from "../src/features/onboarding/onboarding-model.ts";
import { withoutLocalState } from "./test-fixtures.mjs";

// A fixture company with the real local Mapping session store.
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "cs-onboarding-brief-"));
  cpSync(new URL("../content/footwear-example/", import.meta.url), root, {
    recursive: true, filter: withoutLocalState,
  });
  writeFileSync(
    join(root, "company.md"),
    "---\nid: onb-fixture\ntitle: Onboarding fixture\n---\n",
  );
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const call = async (operation, body) => {
    try {
      return localMapper(root, "onb-fixture", operation, body);
    } catch (e) {
      throw Object.assign(new Error(e.message), { status: e.status });
    }
  };
  return {
    api: {
      get: () => call("get"),
      save: (body) => call("save", body),
    },
    call,
  };
}
const ferryYard = () => ({
  ...emptyAnswers(),
  name: "Ferry Yard",
  roles: ["Founder or owner"],
  website: "ferryyard.example",
  records: [
    { name: "Products", sources: ["Shopify"] },
    { name: "Customers", sources: ["Shopify"] },
    { name: "Orders", sources: ["Shopify"] },
  ],
  links: { "customers-orders": "Yes, often", "orders-products": "Yes" },
  rejectedLinks: ["orders-products"],
});

test("onboarding saves its findings as a new Mapping brief", async (t) => {
  const { api } = fixture(t);
  assert.deepEqual(await saveBrief(ferryYard(), api), { saved: true });
  const { input } = await api.get();
  const brief = mapperBrief(ferryYard());
  assert.equal(input.purpose, brief.purpose);
  assert.equal(input.business, brief.business);
  assert.match(input.business, /A customer can place many orders/);
  // The rejected link is absent from the brief.
  assert.doesNotMatch(input.business, /many products/);
  // Questions come from the records (and ticked tasks).
  assert.deepEqual(input.questions, [
    "Which products sell best?",
    "Who are our most valuable customers?",
    "Which orders are late to ship?",
  ]);
});

test("an existing brief is merged into, never overwritten", async (t) => {
  const { api } = fixture(t);
  const session = await api.get();
  const sources = [
    { id: "notes", name: "Notes", kind: "file", content: "Boots.", tool: "" },
  ];
  await api.save({
    revision: session.revision,
    input: {
      purpose: "Our own purpose.",
      business: "We make boots by hand.",
      questions: ["which products sell best?", ...Array.from({ length: 7 }, (_, i) => `Old ${i}?`)],
      sources,
    },
  });
  await saveBrief(ferryYard(), api);
  const { input } = await api.get();
  assert.equal(input.purpose, "Our own purpose.");
  assert.match(input.business, /^We make boots by hand\.\n\nFrom onboarding:\nFerry Yard\./);
  // Duplicates (ignoring case) are skipped and the list stops at ten.
  assert.equal(input.questions.length, 10);
  assert.equal(input.questions[0], "which products sell best?");
  assert.equal(input.questions.at(-1), "Which orders are late to ship?");
  assert.deepEqual(input.sources, sources);
  // Saving again doesn't append the same findings twice.
  await saveBrief(ferryYard(), api);
  assert.equal((await api.get()).input.business, input.business);
});

test("a revision conflict re-reads the brief and retries once", async (t) => {
  const { api, call } = fixture(t);
  let raced = false;
  const racing = {
    ...api,
    // Someone else saves between our read and our save, the first time only.
    async get() {
      const session = await api.get();
      if (!raced) {
        raced = true;
        await call("save", {
          revision: session.revision,
          input: { ...session.input, business: "Written elsewhere." },
        });
      }
      return session;
    },
  };
  assert.deepEqual(await saveBrief(ferryYard(), racing), { saved: true });
  const { input } = await api.get();
  assert.match(input.business, /^Written elsewhere\.\n\nFrom onboarding:/);

  // A second conflict in a row is reported, not retried forever.
  const alwaysStale = {
    get: async () => ({ ...(await api.get()), revision: "stale" }),
    save: api.save,
  };
  await assert.rejects(saveBrief(ferryYard(), alwaysStale), (e) => e.status === 409);
});

test("a draft in progress is left alone", async () => {
  let saved = false;
  const result = await saveBrief(ferryYard(), {
    get: async () => ({
      revision: "r1",
      input: { purpose: "", business: "", questions: [], sources: [] },
      run: "run-1",
      published: null,
    }),
    save: async () => {
      saved = true;
    },
  });
  assert.deepEqual(result, { saved: false, reason: "draft" });
  assert.equal(saved, false);
});

test("merging keeps the business text within the Mapper's limit", () => {
  const merged = mergeBrief(
    { purpose: "", business: "x".repeat(5990), questions: [], sources: [] },
    mapperBrief(ferryYard()),
  );
  assert.equal(merged.business.length, 6000);
});
