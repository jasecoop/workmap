import assert from "node:assert/strict";
import test from "node:test";
import {
  countLabel,
  mapHref,
  mapNode,
  pathTo,
  workMapTree,
} from "./work-map-tree.mjs";

const order = {
  id: "fulfil",
  title: "Fulfil an order",
  lifecycle: {
    containers: [
      {
        id: "root",
        title: "Fulfil an order",
        parent: null,
        transitions: [
          { id: "deliver", title: "Deliver", position: { x: 900, y: 0 } },
          { id: "start", title: "Start production", position: { x: 100, y: 0 } },
          { id: "blank", title: " ", position: { x: 50, y: 0 } },
        ],
      },
      {
        id: "pack",
        title: "Pack and ship",
        parent: "root",
        position: { x: 500, y: 0 },
        transitions: [{ id: "pick", title: "Pick items" }],
      },
    ],
  },
};

test("a map lists its steps and sub-processes in flow order", () => {
  const node = mapNode(order);
  assert.equal(node.href, "#/processes/fulfil");
  assert.deepEqual(
    node.children.map((c) => [c.kind, c.title]),
    [
      ["step", "Start production"],
      ["sub", "Pack and ship"],
      ["step", "Deliver"],
    ],
  );
  const pack = node.children[1];
  assert.equal(pack.href, "#/processes/fulfil?in=pack");
  assert.equal(pack.children[0].href, "#/processes/fulfil?in=pack&step=pick");
  assert.equal(node.children[0].href, "#/processes/fulfil?step=start");
});

test("a map without a canvas lists its defined steps", () => {
  const node = mapNode({
    id: "returns",
    title: "Returns",
    steps: [{ id: "returns.review", title: "Review" }],
  });
  assert.deepEqual(
    node.children.map((c) => [c.kind, c.href]),
    [["step", "#/processes/returns?step=returns.review"]],
  );
});

test("maps sort A to Z and count their contents", () => {
  const tree = workMapTree([order, { id: "a", title: "Answer email" }]);
  assert.deepEqual(
    tree.map((n) => n.title),
    ["Answer email", "Fulfil an order"],
  );
  assert.equal(countLabel(tree[1]), "2 steps · 1 sub");
  assert.equal(countLabel(tree[0]), "0 steps");
});

test("the path to the current page opens its ancestors", () => {
  const tree = workMapTree([order]);
  assert.deepEqual(pathTo(tree, mapHref("fulfil", "pack", "pick")), [
    "fulfil",
    "fulfil/pack",
    "fulfil/pack/pick",
  ]);
  assert.deepEqual(pathTo(tree, "#/processes/fulfil?in=pack&via=x"), [
    "fulfil",
    "fulfil/pack",
  ]);
  assert.deepEqual(pathTo(tree, "#/processes/fulfil?in=gone"), ["fulfil"]);
  assert.deepEqual(pathTo(tree, "#/processes"), []);
});
