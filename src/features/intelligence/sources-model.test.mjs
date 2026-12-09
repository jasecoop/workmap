import test from "node:test";
import assert from "node:assert/strict";
import {
  accept,
  departmentRows,
  dismiss,
  emptySources,
  toolName,
  withAlso,
  withoutAlso,
  withPrimary,
} from "./sources-model.ts";

const base = {
  ...emptySources("order"),
  primary: { tool: "shopify", reads: "Orders" },
  also: [{ tool: "xero", reads: "Invoices" }],
};

test("departments list their objects, with empty sources for unmapped ones", () => {
  const rows = departmentRows(
    [
      { id: "sales", name: "Sales" },
      { id: "empty", name: "Empty" },
    ],
    [
      { id: "order", name: "Order", group: "sales" },
      { id: "deal", name: "Deal", group: "sales" },
    ],
    [base],
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].missing, 1);
  assert.equal(rows[0].rows[1].sources.source, "intelligence/sources/deal.md");
});

test("a tool is either the primary source or also in, never both", () => {
  const promoted = withPrimary(base, { tool: "xero", reads: "Invoices" });
  assert.equal(promoted.primary.tool, "xero");
  assert.deepEqual(promoted.also, []);
  assert.throws(() => withAlso(base, { tool: "shopify", reads: "Orders" }));
  const replaced = withAlso(base, { tool: "stripe", reads: "Charges" }, "xero");
  assert.deepEqual(replaced.also, [{ tool: "stripe", reads: "Charges" }]);
  assert.deepEqual(withoutAlso(base, "xero").also, []);
});

test("accepting a suggestion applies it; dismissing drops it", () => {
  const withSuggestion = {
    ...emptySources("return"),
    suggested: [
      { tool: "shopify", reads: "Refunds", role: "primary", reason: "" },
      { tool: "xero", reads: "Credit notes", role: "also", reason: "" },
    ],
  };
  const accepted = accept(withSuggestion, 0);
  assert.deepEqual(accepted.primary, { tool: "shopify", reads: "Refunds" });
  assert.equal(accepted.suggested.length, 1);
  assert.deepEqual(accept(accepted, 0).also, [
    { tool: "xero", reads: "Credit notes" },
  ]);
  assert.equal(dismiss(withSuggestion, 1).suggested.length, 1);
});

test("tool names prefer the connected tool's title", () => {
  assert.equal(toolName("hubspot"), "HubSpot");
  assert.equal(toolName("hubspot", { hubspot: "HubSpot (EU)" }), "HubSpot (EU)");
  assert.equal(toolName("fit-register"), "Fit register");
});
