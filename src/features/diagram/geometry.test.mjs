import test from "node:test";
import assert from "node:assert/strict";
import {
  automaticPoints,
  anchoredPoints,
  moveLineSegment,
  roundedLinePath,
  restoreRoutes,
  snapPoint,
  midpoint,
} from "./geometry.mjs";
const sides = ["left", "right", "top", "bottom"];
function orthogonal(points) {
  assert.ok(points.flat().every(Number.isFinite));
  for (let i = 1; i < points.length; i++)
    assert.ok(
      points[i][0] === points[i - 1][0] || points[i][1] === points[i - 1][1],
    );
}
test("all port combinations keep endpoints attached when every segment is reshaped", () => {
  for (const source of sides)
    for (const target of sides)
      for (const end of [
        [640, 192],
        [-640, -192],
        [0, 0],
      ]) {
        const start = [32, 64],
          points = automaticPoints(start, end, source, target);
        orthogonal(points);
        assert.deepEqual(points[0], start);
        assert.deepEqual(points.at(-1), end);
        for (let i = 0; i < points.length - 1; i++)
          for (const delta of [-96, 96]) {
            const moved = moveLineSegment(points, i, delta);
            orthogonal(moved);
            assert.deepEqual(moved[0], start);
            assert.deepEqual(moved.at(-1), end);
            const reattached = anchoredPoints(
              [64, 96],
              end,
              source,
              target,
              moved.slice(1, -1),
            );
            orthogonal(reattached);
            assert.deepEqual(reattached[0], [64, 96]);
            assert.deepEqual(reattached.at(-1), end);
            assert.ok(!roundedLinePath(reattached).includes("NaN"));
          }
      }
});
test("rounded bends, midpoint and negative grid positions remain exact", () => {
  assert.match(
    roundedLinePath([
      [0, 0],
      [96, 0],
      [96, 96],
    ]),
    /A 20 20/,
  );
  assert.deepEqual(
    midpoint([
      [0, 0],
      [96, 0],
      [96, 96],
    ]),
    [96, 0],
  );
  assert.deepEqual(snapPoint({ x: -99, y: 65 }), { x: -96, y: 64 });
});
test("route storage accepts only finite versioned geometry", () => {
  for (const value of [null, "null", "bad", "{}", '{"version":2,"routes":{}}'])
    assert.deepEqual(restoreRoutes(value), {});
  const routes = {
    good: [
      [0, 32],
      [96, 32],
    ],
    bad: [[null, 32]],
    empty: [],
    wrong: "oops",
  };
  assert.deepEqual(restoreRoutes(JSON.stringify({ version: 1, routes })), {
    good: routes.good,
  });
});
