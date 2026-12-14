import assert from "node:assert/strict";
import test from "node:test";
import { previewNodes, totalSteps, updatedLabel } from "./map-preview.mjs";

const process = {
  id: "fulfil",
  lifecycle: {
    containers: [
      {
        id: "root",
        parent: null,
        starts: [{ id: "s", event: { kind: "external", event: "Order in" }, target: "state:new" }],
        states: [
          { value: "packed", label: "Packed" },
          { value: "new", label: "New", initial: true },
          { value: "shipped", label: "Shipped" },
        ],
        transitions: [
          { id: "ship", title: "Book the courier", from: "packed", to: "shipped" },
          { id: "pack", title: "Pick and pack", from: "new", to: "packed" },
        ],
      },
      { id: "returns", parent: "root", title: "Returns" },
    ],
  },
};

test("previewNodes follows the flow from the start", () => {
  assert.deepEqual(
    previewNodes(process, 7).map((n) => `${n.kind}:${n.label}`),
    [
      "start:Order in",
      "state:New",
      "step:Pick and pack",
      "state:Packed",
      "step:Book the courier",
      "state:Shipped",
      "sub:Returns",
    ],
  );
  assert.equal(previewNodes(process).length, 5);
});

test("previewNodes falls back to defined steps without a canvas", () => {
  assert.deepEqual(previewNodes({ steps: [{ title: "Quote" }, { title: "" }] }), [
    { kind: "step", label: "Quote" },
  ]);
});

test("totalSteps counts steps inside sub-processes", () => {
  const node = {
    children: [
      { kind: "step", children: [] },
      { kind: "sub", children: [{ kind: "step", children: [] }, { kind: "step", children: [] }] },
    ],
  };
  assert.equal(totalSteps(node), 3);
});

test("updatedLabel reads like a person would say it", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  assert.equal(updatedLabel("2026-12-14T08:00:00Z", now), "today");
  assert.equal(updatedLabel("2026-12-13T08:00:00Z", now), "yesterday");
  assert.equal(updatedLabel("2026-12-11T08:00:00Z", now), "3 days ago");
  assert.equal(updatedLabel("2026-12-02T08:00:00Z", now), "2 Dec");
  assert.equal(updatedLabel("2025-11-28T08:00:00Z", now), "28 Nov 2025");
});
