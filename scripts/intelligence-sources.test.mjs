import test from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readBrain, sourceRoot } from "./compile-brain.mjs";
import { isRecentSourceSave, saveDefinition } from "./write-brain.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";

function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), "ctrlstn-sources-"));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const save = (root, data) =>
  saveDefinition({ revision: readBrain(root).revision, ...data }, root);
const file = (root, object) => join(root, "intelligence/sources", object + ".md");
function replace(root, object, from, to) {
  const path = file(root, object);
  writeFileSync(path, readFileSync(path, "utf8").replace(from, to));
}

test("source Markdown compiles into per-object instructions", () => {
  const brain = readBrain();
  const order = brain.intelligence.sources.find((s) => s.object === "order");
  assert.deepEqual(order.primary, { tool: "shopify", reads: "Orders" });
  assert.deepEqual(order.also, [{ tool: "xero", reads: "Invoices" }]);
  assert.equal(order.source, "intelligence/sources/order.md");
  assert.match(order.notes, /cancelled orders/);
  const returns = brain.intelligence.sources.find((s) => s.object === "return");
  assert.equal(returns.primary, null);
  assert.equal(returns.suggested[0].role, "primary");
});

test("saving a new object's sources creates its Markdown file", (t) => {
  const root = workspace(t);
  assert.ok(!existsSync(file(root, "supplier")));
  save(root, {
    kind: "source",
    mode: "create",
    id: "source.supplier",
    fields: {
      title: "Supplier",
      summary: "Where AI finds supplier records.",
      object: "supplier",
      primary: { tool: "airtable", reads: "Suppliers" },
      also: [],
      suggested: [],
      body: "Only active suppliers.",
    },
  });
  const raw = readFileSync(file(root, "supplier"), "utf8");
  assert.match(raw, /kind: source/);
  assert.match(raw, /tool: airtable/);
  assert.match(raw, /Only active suppliers\./);
  const compiled = readBrain(root).intelligence.sources.find(
    (s) => s.object === "supplier",
  );
  assert.deepEqual(compiled.primary, { tool: "airtable", reads: "Suppliers" });
});

test("editing sources rewrites only that object's file and keeps its notes", (t) => {
  const root = workspace(t);
  save(root, {
    kind: "source",
    mode: "edit",
    id: "source.order",
    fields: {
      primary: { tool: "shopify", reads: "Orders" },
      also: [
        { tool: "xero", reads: "Invoices" },
        { tool: "hubspot", reads: "Deals" },
      ],
    },
  });
  const raw = readFileSync(file(root, "order"), "utf8");
  assert.match(raw, /tool: hubspot/);
  assert.match(raw, /Exclude test and cancelled orders/);
  assert.throws(
    () =>
      save(root, {
        kind: "source",
        mode: "edit",
        id: "source.order",
        fields: { object: "customer" },
      }),
    /belongs to one object/,
  );
});

test("source IDs follow the object they describe", (t) => {
  const root = workspace(t);
  assert.throws(
    () =>
      save(root, {
        kind: "source",
        mode: "create",
        id: "source.other",
        fields: {
          title: "Supplier",
          summary: "x",
          object: "supplier",
          primary: null,
        },
      }),
    /source\.<object ID>/,
  );
});

for (const [name, object, from, to, message] of [
  ["an unknown object", "order", "object: order", "object: invoice", /unknown object/],
  ["a tool listed twice", "order", "tool: xero", "tool: shopify", /each tool appears once/],
  ["a source without what AI reads", "order", "reads: Orders", "reads: ''", /reads must describe/],
  ["an unknown suggestion role", "return", "role: primary", "role: owner", /role must be primary or also/],
]) {
  test(`rejects ${name}`, (t) => {
    const root = workspace(t);
    replace(root, object, from, to);
    assert.throws(() => readBrain(root), message);
  });
}

test("a second file for the same object is rejected", (t) => {
  const root = workspace(t);
  writeFileSync(
    file(root, "order-copy"),
    readFileSync(file(root, "order"), "utf8").replace(
      "id: source.order",
      "id: source.order-copy",
    ),
  );
  assert.throws(() => readBrain(root), /already has sources/);
});

test("a source save is recognised so the open page updates without reloading", (t) => {
  const root = workspace(t);
  save(root, {
    kind: "source",
    mode: "edit",
    id: "source.order",
    fields: { also: [] },
  });
  assert.ok(isRecentSourceSave(file(root, "order")));
  replace(root, "order", "reads: Orders", "reads: Paid orders");
  assert.ok(!isRecentSourceSave(file(root, "order")));
});

test("company entry files direct agents to Intelligence", () => {
  for (const dir of ["../content/footwear-example", "../_templates/company-agent"]) {
    const agents = readFileSync(new URL(`${dir}/AGENTS.md`, import.meta.url), "utf8");
    assert.match(agents, /\(intelligence\/README\.md\)/);
    const readme = readFileSync(new URL(`${dir}/intelligence/README.md`, import.meta.url), "utf8");
    assert.match(readme, /Answer a business data question/);
  }
});
