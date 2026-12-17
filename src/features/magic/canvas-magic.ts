// Moments on the React Flow canvases: the map draws itself the first time
// it is seen, drilling in or out zooms, hovering a step lights its path, a
// newly complete map pulses once, and changed cards glow. Everything works
// on classes and CSS variables; the canvases keep their own behaviour.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import brain from "@/lib/brain";
import type { ProcessContainer } from "../processes/lifecycle-types";
import {
  anyChangeWithin,
  changeOf,
  freshness,
  local,
  nodeKey,
  session,
  type Change,
} from "./freshness";
import { announce, DEPTH, flash, reducedMotion } from "./motion";

type FlowEdge = { id: string; source: string; target: string };
type FlowNode = {
  id: string;
  position: { x: number; y: number };
  className?: string;
  style?: CSSProperties;
};

let firstReveal = true;
const selector = (kind: "node" | "edge", id: string) =>
  `.react-flow__${kind}[data-id="${CSS.escape(id)}"]`;

// Cards appear in reading order (left to right), and changed cards glow.
export function magicNodes<N extends FlowNode>(
  nodes: N[],
  changeFor: (node: N) => Change | undefined = () => undefined,
): N[] {
  const order = [...nodes]
    .sort(
      (a, b) =>
        a.position.x +
        a.position.y * 0.35 -
        (b.position.x + b.position.y * 0.35),
    )
    .map((node) => node.id);
  return nodes.map((node) => {
    const change = changeFor(node);
    return {
      ...node,
      className: [node.className, change && `magic-fresh magic-fresh-${change}`]
        .filter(Boolean)
        .join(" "),
      style: {
        ...node.style,
        "--magic-order": Math.min(order.indexOf(node.id), 24),
      } as CSSProperties,
    };
  });
}

// A process node is fresh when it changed, or when something inside the
// process or subprocess it opens changed.
export function processNodeChange(
  processId: string,
  container: ProcessContainer,
  nodeId: string,
): Change | undefined {
  const direct = changeOf(nodeKey(processId, container.id, nodeId));
  if (direct) return direct;
  const reference = nodeId.match(/^reference:(.+)$/)?.[1];
  const target = container.references?.find((r) => r.id === reference)?.process;
  if (
    target &&
    (changeOf(`process:${target}`) || anyChangeWithin(`node:${target}/`))
  )
    return "changed";
  const child = nodeId.match(/^container:(.+)$/)?.[1];
  if (child && anyChangeWithin(`node:${processId}/${child}/`)) return "changed";
  return undefined;
}

// Starts, ends and steps of one map, for the "complete" moment.
export type Completion = {
  starts: string[];
  ends: string[];
  nodes: string[];
  edges: FlowEdge[];
};
export function processCompletion(c: ProcessContainer): Completion | null {
  if (!c.states.length && !c.transitions.length) return null;
  const sid = (v: string) => `state:${v}`,
    tid = (v: string) => `transition:${v}`;
  const edges: FlowEdge[] = c.transitions.flatMap((t) => [
    ...(t.from === null
      ? []
      : [{ id: `${t.id}:in`, source: sid(t.from), target: tid(t.id) }]),
    ...(t.to === null
      ? []
      : [{ id: `${t.id}:out`, source: tid(t.id), target: sid(t.to) }]),
  ]);
  for (const s of c.starts ?? [])
    if (s.target)
      edges.push({
        id: `entry:${s.id}`,
        source: `start:${s.id}`,
        target: s.target,
      });
  return {
    starts: [
      ...(c.starts ?? []).filter((s) => s.target).map((s) => `start:${s.id}`),
      ...c.states.filter((s) => s.initial).map((s) => sid(s.value)),
    ],
    ends: c.states.filter((s) => s.terminal).map((s) => sid(s.value)),
    nodes: [
      ...c.states.map((s) => sid(s.value)),
      ...c.transitions.map((t) => tid(t.id)),
    ],
    edges,
  };
}
// Breadth-first order from the starts; null when the map is not complete.
function completeOrder(map: Completion) {
  if (map.nodes.length < 2 || !map.starts.length || !map.ends.length)
    return null;
  const seen = new Map<string, number>();
  let layer = [...new Set(map.starts)];
  for (let depth = 0; layer.length; depth++) {
    for (const id of layer) seen.set(id, depth);
    layer = [
      ...new Set(
        map.edges
          .filter((e) => layer.includes(e.source) && !seen.has(e.target))
          .map((e) => e.target),
      ),
    ];
  }
  const done =
    map.nodes.every((id) => seen.has(id)) &&
    map.ends.some((id) => seen.has(id));
  return done ? seen : null;
}

export function useCanvasMagic({
  scope,
  edges,
  depth,
  level,
  completion,
}: {
  scope: string;
  edges: FlowEdge[];
  depth?: number;
  level?: string;
  completion?: Completion | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const edgesRef = useRef(edges);
  useEffect(() => {
    edgesRef.current = edges;
  });
  const lit = useRef<Element[]>([]);

  // The canvas can mount after the first render, so track it as state.
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const attach = useCallback((node: HTMLDivElement | null) => {
    ref.current = node;
    setElement(node);
  }, []);

  // Where the person came from: written when a map is left, read on arrival.
  const arrival = useRef<{ scope: string; depth: number; at: number } | null>(
    null,
  );
  useEffect(() => {
    if (depth === undefined) return;
    try {
      const previous = JSON.parse(session.get(DEPTH) ?? "null");
      if (previous && previous.scope !== scope) arrival.current = previous;
    } catch {
      /* No previous map to zoom from. */
    }
    return () =>
      session.set(DEPTH, JSON.stringify({ scope, depth, at: Date.now() }));
  }, [scope, depth]);

  // First sight: the map draws itself. Arriving deeper or shallower: zoom.
  useEffect(() => {
    if (!element) return;
    // Every time a map opens, except the reload right after your own save.
    document
      .querySelectorAll(".magic-leave")
      .forEach((item) => item.classList.remove("magic-leave"));
    const afterSave = firstReveal && freshness().saved;
    firstReveal = false;
    if (!afterSave) flash(element, "magic-reveal", 1900);
    const from = arrival.current;
    arrival.current = null;
    if (!from || depth === undefined || Date.now() - from.at > 5000) return;
    if (depth > from.depth) flash(element, "magic-drill-in", 560);
    else if (depth < from.depth) flash(element, "magic-drill-out", 560);
  }, [element, scope, depth]);

  // Moving between overview, cards and properties crossfades the cards.
  const previousLevel = useRef(level);
  useEffect(() => {
    if (level !== undefined && previousLevel.current !== level)
      flash(ref.current, "magic-level-shift", 520);
    previousLevel.current = level;
  }, [level]);

  // A map that becomes complete pulses once along its path, then never again.
  const signature = completion ? JSON.stringify(completion) : "";
  useEffect(() => {
    if (!completion || !element) return;
    const key = `workmap.magic.complete.${scope}`;
    const state = local.get(key);
    const order = completeOrder(completion);
    if (!order) {
      if (state !== "celebrated") local.set(key, "incomplete");
      return;
    }
    local.set(key, "celebrated");
    if (state !== "incomplete") return;
    announce({
      kind: "complete",
      title: "Workmap complete",
      text: "Every step now connects from start to finish.",
    });
    const root = element;
    if (reducedMotion()) return;
    const touched: Element[] = [];
    for (const [id, step] of order) {
      const node = root.querySelector(selector("node", id));
      if (node instanceof HTMLElement) {
        node.style.setProperty("--magic-step", String(Math.min(step, 16)));
        touched.push(node);
      }
    }
    for (const edge of completion.edges) {
      const element = root.querySelector(selector("edge", edge.id));
      const step = order.get(edge.source);
      if (element instanceof SVGElement && step !== undefined) {
        element.style.setProperty("--magic-step", String(Math.min(step, 16)));
        touched.push(element);
      }
    }
    touched.forEach((element) => element.classList.add("magic-complete"));
    const timer = window.setTimeout(
      () =>
        touched.forEach((element) =>
          element.classList.remove("magic-complete"),
        ),
      2600,
    );
    return () => window.clearTimeout(timer);
    // The signature stands in for the completion object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [element, scope, signature]);

  function clear() {
    lit.current.forEach((element) => element.classList.remove("magic-lit"));
    lit.current = [];
    ref.current?.classList.remove("magic-tracing");
  }
  useEffect(() => {
    element?.addEventListener("pointerdown", clear);
    return () => element?.removeEventListener("pointerdown", clear);
  }, [element]);

  // Hovering a step lights everything upstream and downstream of it.
  function onNodeMouseEnter(event: ReactMouseEvent, node: { id: string }) {
    const root = ref.current;
    if (!root || event.buttons) return;
    clear();
    const all = edgesRef.current;
    const nodes = new Set([node.id]);
    const lines = new Set<string>();
    for (const forward of [true, false]) {
      const queue = [node.id];
      const seen = new Set(queue);
      while (queue.length) {
        const id = queue.shift()!;
        for (const edge of all) {
          const [from, to] = forward
            ? [edge.source, edge.target]
            : [edge.target, edge.source];
          if (from !== id) continue;
          lines.add(edge.id);
          nodes.add(to);
          if (!seen.has(to)) {
            seen.add(to);
            queue.push(to);
          }
        }
      }
    }
    if (!lines.size) return;
    for (const id of nodes) {
      const element = root.querySelector(selector("node", id));
      if (element) lit.current.push(element);
    }
    for (const id of lines) {
      const element = root.querySelector(selector("edge", id));
      if (element) lit.current.push(element);
    }
    lit.current.forEach((element) => element.classList.add("magic-lit"));
    root.classList.add("magic-tracing");
  }

  return { ref: attach, onNodeMouseEnter, onNodeMouseLeave: clear };
}

// How deep a map sits: the company map is 0, a process opened from it is 1,
// and each subprocess or referenced process below adds one.
export function processDepth(
  process: { process_role?: string },
  trail: string[],
  path: unknown[],
) {
  const below = trail.filter(
    (id) =>
      brain.processes.find((p) => p.id === id)?.process_role !== "company-root",
  ).length;
  return (
    (process.process_role === "company-root" ? 0 : 1) + below + path.length
  );
}
