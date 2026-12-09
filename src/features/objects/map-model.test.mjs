import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultLayout,
  groups,
  objects,
  restoreLayout,
  visibleRelationships,
} from "./map-model.ts";

test("free diagram positions round trip beyond former group boundaries", () => {
  const layout = defaultLayout();
  layout.product = { x: -12000, y: 9000 };
  const restored = restoreLayout(
    JSON.stringify({ version: 2, positions: layout }),
  );
  assert.deepEqual(restored.product, layout.product);
  assert.deepEqual(restored.supply, defaultLayout().supply);
});

test("layout round trips and safely restores corrupt or obsolete storage", () => {
  const layout = defaultLayout();
  layout.supply = { x: 123, y: -80 };
  layout.product = { x: 56, y: 144 };
  assert.deepEqual(
    restoreLayout(JSON.stringify({ version: 2, positions: layout })),
    layout,
  );
  for (const raw of [
    null,
    "broken json",
    "null",
    '{"version":99}',
    '{"version":1,"positions":null}',
  ])
    assert.deepEqual(restoreLayout(raw), defaultLayout());
  const restored = restoreLayout(
    JSON.stringify({
      version: 2,
      positions: {
        product: { x: -100, y: 9999 },
        sku: { x: "bad", y: 80 },
        extra: { x: 2, y: 3 },
      },
    }),
  );
  assert.deepEqual(restored.product, { x: -100, y: 9999 });
  assert.deepEqual(restored.sku, defaultLayout().sku);
  assert.equal(restored.extra, undefined);
});

test("legacy layouts migrate relative cards into absolute coordinates once", () => {
  const legacy = Object.fromEntries(
    [...groups, ...objects].map((item) => [item.id, { ...item.position }]),
  );
  legacy.supply = { x: -152, y: 48 };
  legacy.product = { x: 64, y: 120 };
  const migrated = restoreLayout(
    JSON.stringify({ version: 1, positions: legacy }),
  );
  for (const object of objects)
    assert.deepEqual(migrated[object.id], {
      x: legacy[object.group].x + legacy[object.id].x,
      y: legacy[object.group].y + legacy[object.id].y,
    });
  assert.deepEqual(migrated.supply, legacy.supply);
  assert.deepEqual(
    restoreLayout(JSON.stringify({ version: 2, positions: migrated })),
    migrated,
  );
});

test("moving a summary does not reposition its diagram objects", () => {
  const layout = defaultLayout();
  const before = { ...layout.product };
  layout.supply = { x: 1500, y: -800 };
  const restored = restoreLayout(
    JSON.stringify({ version: 2, positions: layout }),
  );
  assert.deepEqual(restored.product, before);
  assert.deepEqual(restored.supply, layout.supply);
});

test("selection reveals only related connections; all mode includes cross-group links", () => {
  assert.equal(visibleRelationships(null, false).length, 0);
  assert.equal(visibleRelationships("product", false).length, 2);
  assert.equal(visibleRelationships(null, true).length, 8);
  assert.ok(
    visibleRelationships("customer", false).some((l) => l.to === "order"),
  );
});
