import test from "node:test";
import assert from "node:assert/strict";
import {
  addCheckedRecord,
  addProperty,
  moveProperty,
  namedRecords,
  propertiesBrief,
  propertyCount,
  propertySources,
  removeCheckedRecord,
  removeProperty,
  renameProperty,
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
