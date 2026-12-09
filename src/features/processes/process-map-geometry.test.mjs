import test from "node:test";
import assert from "node:assert/strict";
import {
  graphLayout,
  miniature,
  transitionPorts,
  zoomTarget,
  parentCamera,
} from "./process-map-geometry.ts";
const model = () => ({
  id: "parent",
  parent: null,
  states: [
    { value: "a", position: { x: -500, y: 200 } },
    { value: "b", position: { x: 500, y: -200 } },
  ],
  transitions: [{ id: "move", from: "a", to: "b", trigger: "manual" }],
});
test("subprocess window and miniature use the real graph including nested children", () => {
  const c = model(),
    child = {
      id: "child",
      parent: "parent",
      states: [],
      transitions: [],
      position: { x: 700, y: 500 },
    };
  const graph = graphLayout(c, [c, child]);
  assert.deepEqual(
    graph.nodes.find((n) => n.id === "container:child"),
    {
      id: "container:child",
      x: 700,
      y: 500,
      width: 320,
      height: 192,
      kind: "subprocess",
    },
  );
  const mini = miniature(c, [c, child]);
  assert.equal(mini.edges.length, 2);
  assert.equal(mini.nodes.length, 4);
  for (const n of mini.nodes) {
    assert.ok(n.x >= 16 && n.x <= 272);
    assert.ok(n.y >= 12 && n.y <= 88);
  }
  assert.deepEqual(miniature({ ...c, states: [], transitions: [] }, []), {
    nodes: [],
    edges: [],
  });
});
test("zoom entry needs a subprocess under the pointer at a close zoom", () => {
  const nodes = [
    {
      id: "container:child",
      kind: "subprocess",
      x: 32,
      y: 64,
      width: 320,
      height: 192,
    },
  ];
  assert.equal(
    zoomTarget(nodes, { x: 100, y: 200, zoom: 2 }, { x: 200, y: 400 }),
    "child",
  );
  assert.equal(
    zoomTarget(nodes, { x: 100, y: 200, zoom: 1 }, { x: 200, y: 400 }),
    undefined,
  );
  assert.equal(
    zoomTarget(nodes, { x: 100, y: 200, zoom: 2 }, { x: 20, y: 20 }),
    undefined,
  );
  const restored = parentCamera(nodes[0], 1000, 700, 2);
  assert.equal(restored.zoom, 1);
  assert.equal(zoomTarget(nodes, restored, { x: 500, y: 350 }), undefined);
  assert.equal(restored.x + (32 + 160) * restored.zoom, 500);
});
test("connections route to all four sides and preserve explicitly chosen handles", () => {
  const t = {};
  assert.deepEqual(
    transitionPorts(t, "input", { x: 0, y: 0 }, { x: 200, y: 20 }),
    ["right", "left"],
  );
  assert.deepEqual(
    transitionPorts(t, "input", { x: 0, y: 0 }, { x: -200, y: 20 }),
    ["left", "right"],
  );
  assert.deepEqual(
    transitionPorts(t, "input", { x: 0, y: 0 }, { x: 20, y: 200 }),
    ["bottom", "top"],
  );
  assert.deepEqual(
    transitionPorts(t, "input", { x: 0, y: 0 }, { x: 20, y: -200 }),
    ["top", "bottom"],
  );
  assert.deepEqual(
    transitionPorts(
      { handles: { input: ["top", "right"] } },
      "input",
      { x: 0, y: 0 },
      { x: 200, y: 20 },
    ),
    ["top", "right"],
  );
});

test("shared references appear in miniatures with handoffs and zoom to their canonical target", () => {
  const c = {
    ...model(),
    states: [],
    transitions: [],
    references: [
      { id: "first", process: "shared", position: { x: 0, y: 0 } },
      { id: "second", process: "other", position: { x: 480, y: 0 } },
    ],
    handoffs: [{ from: "reference:first", to: "reference:second" }],
  };
  const graph = graphLayout(c, [c]);
  assert.equal(graph.nodes.length, 2);
  assert.deepEqual(graph.edges, [
    { source: "reference:first", target: "reference:second" },
  ]);
  assert.equal(miniature(c, [c]).edges.length, 1);
  assert.equal(
    zoomTarget(graph.nodes, { x: 0, y: 0, zoom: 2 }, { x: 160, y: 100 }),
    "reference:first",
  );
});

test("start nodes and their outgoing connections appear in the full map and miniature", () => {
  const c = model();
  c.starts = [{ id: "entry", event: { kind: "manual" }, target: "transition:move", position: { x: -800, y: 0 } }];
  const graph = graphLayout(c, [c]);
  assert.equal(graph.nodes.find((n) => n.id === "start:entry").x, -800);
  assert.ok(graph.edges.some((e) => e.source === "start:entry" && e.target === "transition:move"));
  assert.ok(miniature(c, [c]).nodes.some((n) => n.kind === "start"));
  c.starts[0].target = null;
  assert.ok(!graphLayout(c, [c]).edges.some((e) => e.source === "start:entry"));
});

test("crowded maps are spread evenly so nothing overlaps, and roomy maps are left alone", () => {
  // As drawn by onboarding: states 256 apart with actions half-way, a branch 96 below.
  const crowded = {
    id: "invoice", title: "Invoice", parent: null, object: null, state_property: null, notes: "",
    states: [
      { value: "Draft", label: "Draft", position: { x: 0, y: 0 } },
      { value: "Sent", label: "Sent", position: { x: 256, y: 0 } },
      { value: "Paid", label: "Paid", position: { x: 512, y: 0 } },
    ],
    transitions: [
      { id: "send", title: "Send", from: "Draft", to: "Sent", trigger: "manual", position: { x: 128, y: 0 } },
      { id: "pay", title: "Pay", from: "Sent", to: "Paid", trigger: "manual", position: { x: 384, y: 0 } },
      { id: "chase", title: "Chase", from: "Sent", to: "Paid", trigger: "manual", position: { x: 384, y: 96 } },
    ],
  };
  const graph = graphLayout(crowded, [crowded]);
  assert.equal(graph.spread, true);
  const n = graph.nodes;
  for (let i = 0; i < n.length; i++)
    for (let j = i + 1; j < n.length; j++) {
      const a = n[i], b = n[j];
      const clear =
        a.x + a.width + 48 <= b.x || b.x + b.width + 48 <= a.x ||
        a.y + a.height + 48 <= b.y || b.y + b.height + 48 <= a.y;
      assert.ok(clear, `${a.id} and ${b.id} are too close`);
    }
  // The shape is kept: left-to-right order and the branch below.
  const x = (id) => n.find((m) => m.id === id).x;
  assert.ok(x("state:Draft") < x("transition:send") && x("transition:send") < x("state:Sent"));
  assert.ok(n.find((m) => m.id === "transition:chase").y > n.find((m) => m.id === "transition:pay").y);

  const roomy = { ...crowded, states: crowded.states.map((s, i) => ({ ...s, position: { x: i * 576, y: 0 } })),
    transitions: crowded.transitions.slice(0, 2).map((t, i) => ({ ...t, position: { x: 288 + i * 576 - 48, y: 0 } })) };
  const plain = graphLayout(roomy, [roomy]);
  assert.equal(plain.spread, false);
  assert.deepEqual(plain.nodes.map((m) => [m.x, m.y]), [[0, 0], [576, 0], [1152, 0], [240, 0], [816, 0]]);
});
