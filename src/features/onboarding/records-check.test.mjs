import test from "node:test";
import assert from "node:assert/strict";
import {
  addCheckedRecord,
  addProperty,
  guessedProperties,
  moveProperty,
  namedRecords,
  propertiesBrief,
  propertyCount,
  propertySources,
  removeCheckedRecord,
  removeProperty,
  renameProperty,
  withSuggested,
} from "./records-check.ts";

const prop = (id, name, source = "Square", type = "Text") => ({ id, name, type, source });
const crumb = () => ({
  records: [
    { name: "Order", sources: ["Square"], steps: ["Sell bread"], properties: [prop("p1", "Order number", "Square", "ID"), prop("p2", "Total", "Square", "Money")] },
    { name: "Invoice", sources: ["Xero"], steps: ["Get paid"], properties: [prop("p3", "Due date", "Xero", "Date")] },
  ],
  unplaced: [prop("p4", "Tracking reference", "Xero")],
});

test("records named so far come from the revenue records and each step's findings", () => {
  const flow = [
    { id: "s1", title: "Buy ingredients" },
    { id: "s2", title: "Sell bread" },
  ];
  const insights = {
    s1: { found: { records: ["Supplier order"] } },
    s2: { found: { records: ["Order", "supplier ORDER"] } },
  };
  const map = namedRecords([{ name: "Order" }], flow, insights);
  assert.deepEqual(
    map.records.map((r) => [r.name, r.steps]),
    [
      ["Order", ["Sell bread"]],
      ["Supplier order", ["Buy ingredients", "Sell bread"]],
    ],
  );
  assert.deepEqual(map.unplaced, []);
});

test("a property moves to another record, before another, or back to the tray", () => {
  let map = moveProperty(crumb(), "p4", "Invoice");
  assert.deepEqual(map.records[1].properties.map((p) => p.id), ["p3", "p4"]);
  assert.deepEqual(map.unplaced, []);
  map = moveProperty(map, "p2", "Invoice", "p3");
  assert.deepEqual(map.records[1].properties.map((p) => p.id), ["p2", "p3", "p4"]);
  assert.deepEqual(map.records[0].properties.map((p) => p.id), ["p1"]);
  map = moveProperty(map, "p1", null);
  assert.deepEqual(map.unplaced.map((p) => p.id), ["p1"]);
  // Unknown property or record: nothing changes.
  assert.equal(moveProperty(map, "p9", "Invoice"), map);
  assert.equal(moveProperty(map, "p1", "Nowhere"), map);
});

test("properties are removed, renamed and added; records added and removed", () => {
  let map = removeProperty(crumb(), "p2");
  assert.equal(propertyCount(map), 3);
  map = renameProperty(map, "p1", "  Order   no. ");
  assert.equal(map.records[0].properties[0].name, "Order no.");
  assert.equal(renameProperty(map, "p1", "  "), map);
  map = addProperty(map, "Order", "Pickup date");
  assert.deepEqual(map.records[0].properties.at(-1), { id: "p5", name: "Pickup date", type: "", source: "" });
  assert.equal(addProperty(map, "Order", "pickup DATE"), map);
  map = addCheckedRecord(map, "Supplier order");
  assert.equal(addCheckedRecord(map, "supplier order"), map);
  map = removeCheckedRecord(map, "Invoice");
  assert.deepEqual(map.records.map((r) => r.name), ["Order", "Supplier order"]);
  assert.deepEqual(map.unplaced.map((p) => p.id), ["p4", "p3"]);
});

test("the brief lists each record's properties; the tally names the tools", () => {
  assert.deepEqual(propertySources(crumb()), ["Square", "Xero"]);
  assert.equal(
    propertiesBrief(crumb()),
    "Records and their properties (checked by the person): Order: Order number, id, from Square; Total, money, from Square. Invoice: Due date, date, from Xero.",
  );
  assert.equal(propertiesBrief(undefined), "");
});

test("a later read adds only new records, with free IDs", () => {
  const p2 = (id, name) => ({ id, name, type: "", source: "Square" });
  const first = {
    records: [{ name: "Order", sources: [], steps: [], properties: [p2("p1", "Total")] }],
    unplaced: [],
  };
  let got = withSuggested(undefined, first, []);
  assert.equal(got.properties, first);
  assert.deepEqual(got.offered, ["Order"]);

  // The person removes Order; a later read adds Invoice but not Order again.
  const removed = { records: [], unplaced: [] };
  const later = {
    records: [
      ...first.records,
      { name: "Invoice", sources: [], steps: [], properties: [p2("p1", "Due date")] },
    ],
    unplaced: [],
  };
  got = withSuggested(removed, later, got.offered);
  assert.deepEqual(got.properties.records.map((r) => r.name), ["Invoice"]);
  assert.deepEqual(got.offered, ["Order", "Invoice"]);

  // Nothing new: the same object back.
  const again = withSuggested(got.properties, later, got.offered);
  assert.equal(again.properties, got.properties);

  // A clashing ID is renumbered.
  const mine = {
    records: [{ name: "Order", sources: [], steps: [], properties: [p2("p1", "Total")] }],
    unplaced: [],
  };
  const clash = withSuggested(mine, later, ["Order"]);
  const ids = clash.properties.records.flatMap((r) => r.properties.map((p) => p.id));
  assert.equal(new Set(ids).size, ids.length);
});

test("guessed properties are told apart from ones read from tools", () => {
  const map = {
    records: [
      {
        name: "Order",
        sources: [],
        steps: [],
        properties: [
          { id: "p1", name: "Total", type: "Money", source: "Square" },
          { id: "p2", name: "Child’s name", type: "Text", source: "Shopify", guessed: true },
        ],
      },
    ],
    unplaced: [],
  };
  assert.deepEqual(propertySources(map), ["Square"]);
  assert.deepEqual(guessedProperties(map), { count: 1, tools: ["Shopify"] });
  assert.match(propertiesBrief(map), /Child’s name, text, a guess for Shopify/);
  assert.match(propertiesBrief(map), /Total, money, from Square/);
});
