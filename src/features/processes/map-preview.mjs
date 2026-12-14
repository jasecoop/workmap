// The small picture of a Workmap on its card (Paper board ②g): the map's
// first few elements in flow order, coloured as on the canvas: how it starts
// (orange), its steps (blue) and the states between them (green).

const startLabel = (start) => {
  if (start.label?.trim()) return start.label.trim();
  const event = start.event ?? {};
  if (event.kind === "external" && event.event) return event.event;
  if (event.kind === "object-change" && event.value) return String(event.value);
  if (event.kind === "schedule" && event.frequency) return event.frequency;
  return "Start";
};

/** Up to `limit` preview nodes: `{ kind: "start" | "step" | "state" | "sub", label }`. */
export function previewNodes(process, limit = 5) {
  const containers = process.lifecycle?.containers ?? [];
  const root = containers.find((c) => !c.parent);
  if (!root)
    return (process.steps ?? [])
      .filter((s) => s.title?.trim())
      .slice(0, limit)
      .map((s) => ({ kind: "step", label: s.title }));

  const nodes = [];
  const push = (kind, label) => nodes.length < limit && nodes.push({ kind, label });
  const states = root.states ?? [];
  const transitions = (root.transitions ?? []).filter((t) => t.title?.trim());
  const start = root.starts?.[0];
  if (start) push("start", startLabel(start));

  // Follow the flow from where the map starts.
  const target = start?.target?.startsWith("state:") ? start.target.slice(6) : null;
  let state =
    states.find((s) => s.value === target) ?? states.find((s) => s.initial) ?? states[0];
  const seen = new Set();
  while (nodes.length < limit) {
    if (state) {
      if (seen.has(`s:${state.value}`)) break;
      seen.add(`s:${state.value}`);
      push("state", state.label || state.value);
    }
    const next = transitions.find(
      (t) => !seen.has(`t:${t.id}`) && (state ? t.from === state.value : !t.from),
    );
    if (!next) break;
    seen.add(`t:${next.id}`);
    push("step", next.title);
    state = states.find((s) => s.value === next.to);
    if (!state) break;
  }
  // Steps the flow didn't reach (drafts without states, branches).
  if (!nodes.some((n) => n.kind === "step"))
    for (const t of transitions) push("step", t.title);
  for (const sub of containers.filter((c) => c.parent === root.id))
    push("sub", sub.title);
  return nodes;
}

/** Every step in a Workmap, including those in its sub-processes. */
export function totalSteps(node) {
  return node.children.reduce(
    (n, child) => n + (child.kind === "step" ? 1 : totalSteps(child)),
    0,
  );
}

/** "today", "yesterday", "3 days ago", or "9 Dec" (with the year when it
 * isn't this year). */
export function updatedLabel(iso, now = new Date()) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const day = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day(now) - day(date)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}
