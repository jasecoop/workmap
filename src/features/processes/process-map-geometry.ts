import type {
  CanvasPosition,
  LifecycleTransition,
  ProcessContainer,
} from "./lifecycle-types.ts";
export type PortSide = "left" | "right" | "top" | "bottom";
export type MiniNode = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind:
    | "state"
    | "action"
    | "automation"
    | "subprocess"
    | "start"
    | "decision"
    | "sticky";
};
/** Each card's size as drawn, used until the card is measured on screen. */
export const CARD_SIZE = {
  state: { width: 260, height: 128 },
  action: { width: 320, height: 224 },
  start: { width: 320, height: 96 },
  decision: { width: 320, height: 176 },
  sticky: { width: 320, height: 160 },
};
/** Measured card sizes by node ID; cards grow to fit their rows. */
export type CardSizes = Record<
  string,
  { width?: number; height?: number } | undefined
>;
export type Camera = { x: number; y: number; zoom: number };
export const WINDOW_SIZE = { width: 320, height: 192 };
export function graphLayout(
  c: ProcessContainer,
  all: ProcessContainer[],
  sizes: CardSizes = {},
) {
  const sized = (id: string, card: { width: number; height: number }) => ({
    width: sizes[id]?.width || card.width,
    height: sizes[id]?.height || card.height,
  });
  const nodes: MiniNode[] = c.states.map((s, i) => ({
    id: `state:${s.value}`,
    ...(s.position ?? { x: i * 576, y: 0 }),
    ...sized(`state:${s.value}`, CARD_SIZE.state),
    kind: "state",
  }));
  c.transitions.forEach((t, i) => {
    // A review without a place of its own sits to the right of its action.
    const after = t.after
      ? nodes.find((n) => n.id === `transition:${t.after}`)
      : undefined;
    const a = after ?? nodes.find((n) => n.id === `state:${t.from}`),
      b = nodes.find((n) => n.id === `state:${t.to}`);
    nodes.push({
      id: `transition:${t.id}`,
      ...(t.position ?? {
        x: a && b ? (a.x + b.x) / 2 : 288,
        y: a && b ? (a.y + b.y) / 2 : 224 + i * 160,
      }),
      ...sized(`transition:${t.id}`, CARD_SIZE.action),
      kind: t.trigger === "automatic" ? "automation" : "action",
    });
  });
  all
    .filter((item) => item.parent === c.id)
    .forEach((child, i) =>
      nodes.push({
        id: `container:${child.id}`,
        ...(child.position ?? { x: i * 384, y: 320 }),
        ...WINDOW_SIZE,
        kind: "subprocess",
      }),
    );
  (c.references ?? []).forEach((ref, i) =>
    nodes.push({
      id: `reference:${ref.id}`,
      ...(ref.position ?? { x: i * 480, y: 0 }),
      ...WINDOW_SIZE,
      kind: "subprocess",
    }),
  );
  (c.starts ?? []).forEach((start, i) =>
    nodes.push({
      id: `start:${start.id}`,
      ...(start.position ?? { x: -416, y: i * 192 }),
      ...sized(`start:${start.id}`, CARD_SIZE.start),
      kind: "start",
    }),
  );
  // A decision sits beside the state where it's asked, unless it was placed.
  (c.decisions ?? []).forEach((d) => {
    const at = nodes.find((n) => n.id === `state:${d.at}`);
    nodes.push({
      id: `decision:${d.id}`,
      ...(d.position ?? {
        x: (at?.x ?? 0) + (at?.width ?? 0) + NODE_GAP,
        y: at?.y ?? 0,
      }),
      ...sized(`decision:${d.id}`, CARD_SIZE.decision),
      kind: "decision",
    });
  });
  (c.stickies ?? []).forEach((note) =>
    nodes.push({
      id: `sticky:${note.id}`,
      ...(note.position ?? { x: 0, y: 0 }),
      ...sized(`sticky:${note.id}`, CARD_SIZE.sticky),
      kind: "sticky",
    }),
  );
  const edges = c.transitions.flatMap((t) => [
    // A review comes straight after the action it checks.
    ...(t.after
      ? [{ source: `transition:${t.after}`, target: `transition:${t.id}` }]
      : []),
    ...(t.from === null
      ? []
      : [{ source: `state:${t.from}`, target: `transition:${t.id}` }]),
    ...(t.to === null
      ? []
      : [{ source: `transition:${t.id}`, target: `state:${t.to}` }]),
  ]);
  edges.push(
    ...(c.starts ?? []).flatMap((start) =>
      start.target
        ? [{ source: `start:${start.id}`, target: start.target }]
        : [],
    ),
  );
  edges.push(
    ...(c.handoffs ?? []).map((h) => ({ source: h.from, target: h.to })),
  );
  const { nodes: placed, spread } = spreadNodes(nodes);
  return { nodes: placed, edges, spread };
}

/** The clear space every pair of map elements keeps between them. */
export const NODE_GAP = 80;

type Axis = "x" | "y";
const size = { x: "width", y: "height" } as const;
const mid = (n: MiniNode, axis: Axis) => n[axis] + n[size[axis]] / 2;

/**
 * Widen the gaps along one axis so that elements which overlap on the other
 * axis keep `gap` clear space between them. Elements sharing a centre line
 * move together as a column (or row), and columns keep their order, so the
 * map's shape stays as drawn. A gap that is already wide enough is kept.
 */
function widen(nodes: MiniNode[], axis: Axis, gap: number) {
  const other: Axis = axis === "x" ? "y" : "x";
  const lines = [...new Set(nodes.map((n) => mid(n, axis)))].sort((a, b) => a - b);
  const members = lines.map((v) => nodes.filter((n) => mid(n, axis) === v));
  const moved: number[] = [];
  lines.forEach((v, i) => {
    let at = i ? moved[i - 1] + (v - lines[i - 1]) : v;
    for (let j = 0; j < i; j++)
      for (const a of members[j])
        for (const b of members[i]) {
          const across = Math.abs(mid(a, other) - mid(b, other));
          if (across >= (a[size[other]] + b[size[other]]) / 2 + gap) continue;
          at = Math.max(at, moved[j] + (a[size[axis]] + b[size[axis]]) / 2 + gap);
        }
    moved.push(at);
  });
  return nodes.map((n) => {
    const i = lines.indexOf(mid(n, axis));
    return { ...n, [axis]: n[axis] + (moved[i] - lines[i]) };
  });
}

/**
 * Elements drawn exactly on top of each other (often ones written without a
 * place of their own) are stacked downwards first, so spreading can part them.
 */
function unstack(nodes: MiniNode[], gap: number) {
  const taken = new Map<string, number>();
  return nodes.map((n) => {
    const key = `${n.x},${n.y}`;
    const below = taken.get(key);
    taken.set(key, (below ?? n.y) + n.height + gap);
    return below === undefined ? n : { ...n, y: below };
  });
}

/**
 * Make a crowded map legible: widen columns, then rows, until no two
 * elements overlap or sit closer than `gap`. Maps that already have room come
 * back unchanged.
 */
export function spreadNodes<N extends MiniNode>(
  nodes: N[],
  gap = NODE_GAP,
): { nodes: N[]; spread: boolean } {
  if (nodes.length < 2) return { nodes, spread: false };
  const out = widen(widen(unstack(nodes, gap), "x", gap), "y", gap) as N[];
  const spread = out.some((n, i) => n.x !== nodes[i].x || n.y !== nodes[i].y);
  return { nodes: spread ? out : nodes, spread };
}

export function miniature(c: ProcessContainer, all: ProcessContainer[]) {
  const { nodes, edges } = graphLayout(c, all);
  const graph = { nodes, edges };
  if (!graph.nodes.length) return graph;
  const minX = Math.min(...graph.nodes.map((n) => n.x)),
    minY = Math.min(...graph.nodes.map((n) => n.y));
  const width = Math.max(...graph.nodes.map((n) => n.x + n.width)) - minX;
  const height = Math.max(...graph.nodes.map((n) => n.y + n.height)) - minY;
  const scale = Math.min(256 / width, 76 / height);
  return {
    ...graph,
    nodes: graph.nodes.map((n) => ({
      ...n,
      x: 16 + (256 - width * scale) / 2 + (n.x - minX + n.width / 2) * scale,
      y: 12 + (76 - height * scale) / 2 + (n.y - minY + n.height / 2) * scale,
      width: 10,
      height: 10,
    })),
  };
}
export function automaticPorts(
  from: CanvasPosition,
  to: CanvasPosition,
): [PortSide, PortSide] {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  return Math.abs(dx) >= Math.abs(dy)
    ? dx >= 0
      ? ["right", "left"]
      : ["left", "right"]
    : dy >= 0
      ? ["bottom", "top"]
      : ["top", "bottom"];
}
export function transitionPorts(
  t: LifecycleTransition,
  side: "input" | "output",
  from: CanvasPosition,
  to: CanvasPosition,
): [PortSide, PortSide] {
  return t.handles?.[side] ?? automaticPorts(from, to);
}
export function zoomTarget(
  nodes: MiniNode[],
  camera: Camera,
  pointer: CanvasPosition,
) {
  if (camera.zoom < 1.65) return undefined;
  const x = (pointer.x - camera.x) / camera.zoom,
    y = (pointer.y - camera.y) / camera.zoom;
  return nodes
    .find(
      (n) =>
        n.kind === "subprocess" &&
        x >= n.x &&
        x <= n.x + n.width &&
        y >= n.y &&
        y <= n.y + n.height,
    )
    ?.id.replace("container:", "");
}
export function parentCamera(
  node: MiniNode,
  width: number,
  height: number,
  zoom: number,
): Camera {
  const z = Math.min(1, zoom);
  return {
    zoom: z,
    x: width / 2 - (node.x + node.width / 2) * z,
    y: height / 2 - (node.y + node.height / 2) * z,
  };
}
