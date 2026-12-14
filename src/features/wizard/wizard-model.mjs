// The new-process wizard: turns plain-English answers (a name, what starts
// it, how it ends, the big steps) into a lifecycle map the canvas can show
// and edit. Each step is either an action (one piece of work) or a process
// (a smaller map of its own, mapped later).
//
// Layout: the trigger on the left, then the steps in rows of three (back
// and forth), each leading straight to the next; the end states close the last row. A step
// that's a process is a window on the map, mapped later.

import { addReview } from "../processes/step-model.mjs";

const SLOT = 384;
const ROW = 288;
const PER_ROW = 3;

export const ROOT = "main";

export const emptyDraft = () => ({
  title: "",
  group: null,
  audience: "team",
  trigger: "",
  done: "",
  stopped: "",
  steps: [],
});

let counter = 0;
/** A short, stable ID for a new step line. */
export const lineId = () =>
  `s${Date.now().toString(36)}${(counter++).toString(36)}`;

const clean = (text) => (text ?? "").trim();
export const stepsOf = (draft) =>
  draft.steps.filter((step) => clean(step.title));

/** A step line that sounds like a whole process: several things joined up. */
export function soundsBig(title) {
  const t = clean(title).toLowerCase();
  if (!t) return false;
  return (
    /\b(and|then)\b/.test(t) ||
    /^(do|run|handle|manage|deliver|chase|onboard|plan|launch|win|fulfil|fulfill)\b/.test(
      t,
    ) ||
    t.split(/\s+/).length > 6
  );
}

const processId = (step) => `process-${step.id}`;
const nodeOf = (step) =>
  step.kind === "process"
    ? `container:${processId(step)}`
    : `transition:step-${step.id}`;
/** Where the n-th thing after the trigger sits. Rows run back and forth,
 * so the link from one row to the next goes straight down. */
const slot = (n, kind) => {
  const row = Math.floor(n / PER_ROW);
  const col = row % 2 ? PER_ROW - 1 - (n % PER_ROW) : n % PER_ROW;
  return {
    x: col * SLOT + (kind === "state" ? 64 : 0),
    y: row * ROW + (kind === "process" ? -32 : 0),
  };
};

/** The map for a draft: one root container and a child per process step. */
export function buildLifecycle(draft) {
  const steps = stepsOf(draft);
  const root = {
    id: ROOT,
    title: clean(draft.title) || "New process",
    parent: null,
    object: null,
    state_property: null,
    notes: "",
    starts: [],
    states: [],
    transitions: [],
    references: [],
    handoffs: [],
  };
  const children = [];
  steps.forEach((step, i) => {
    const last = i === steps.length - 1;
    const next = steps[i + 1];
    if (step.kind === "process") {
      const id = processId(step);
      children.push({
        id,
        title: clean(step.title),
        parent: ROOT,
        object: null,
        state_property: null,
        notes: "",
        position: slot(i, "process"),
        states: [],
        transitions: [],
        references: [],
        handoffs: [],
      });
      root.handoffs.push(
        link(`container:${id}`, last ? "state:done" : nodeOf(next)),
      );
    } else {
      root.transitions.push({
        id: `step-${step.id}`,
        title: clean(step.title),
        from: null,
        to: last ? "done" : null,
        action: null,
        step: null,
        trigger: "manual",
        notes: "",
        position: slot(i, "action"),
      });
      if (!last) root.handoffs.push(link(nodeOf(step), nodeOf(next)));
    }
  });
  const end = slot(steps.length, "state");
  root.states.push({
    value: "done",
    label: clean(draft.done) || "Done",
    initial: false,
    terminal: true,
    position: end,
  });
  if (clean(draft.stopped))
    root.states.push({
      value: "stopped",
      label: clean(draft.stopped),
      initial: false,
      terminal: true,
      position: { x: end.x, y: end.y + 192 },
    });
  root.starts.push({
    id: "start",
    label: clean(draft.trigger) || "It starts",
    event: { kind: "manual" },
    target: steps[0] ? nodeOf(steps[0]) : "state:done",
    position: { x: -320, y: 0 },
  });
  return { version: 1, notes: "", containers: [root, ...children] };
}

function link(from, to) {
  const part = (id) => id.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  return {
    id: `next-${part(from)}-${part(to)}`,
    title: "",
    from,
    to,
    kind: "handoff",
    object: null,
    notes: "",
  };
}

/** The root container's steps people do: every action that isn't a review. */
export function actionsOf(model) {
  const root = model.containers.find((c) => !c.parent);
  return (root?.transitions ?? []).filter((t) => !t.review);
}

/** The processes inside the map, to map next. */
export function processesOf(model) {
  const root = model.containers.find((c) => !c.parent);
  return model.containers.filter((c) => c.parent === root?.id);
}

/** Change one step in the root container. */
export function patchStep(model, id, change) {
  return {
    ...model,
    containers: model.containers.map((c) =>
      c.parent
        ? c
        : {
            ...c,
            transitions: c.transitions.map((t) =>
              t.id === id ? (typeof change === "function" ? change(t) : { ...t, ...change }) : t,
            ),
          },
    ),
  };
}

/** Which way a row of the map runs: 1 left to right, -1 back. */
export const rowDirection = (at) =>
  Math.round(at.y / ROW) % 2 ? -1 : 1;

/**
 * Make room after a step on the root map: whatever comes after it in the
 * same row moves along by `by` (back the other way when negative), so a
 * review can sit after its action.
 */
export function shiftAfter(model, at, by) {
  const dir = rowDirection(at);
  const move = (item) =>
    item.position &&
    (item.position.x - at.x) * dir > 0 &&
    Math.abs(item.position.y - at.y) < 96
      ? {
          ...item,
          position: { ...item.position, x: item.position.x + by * dir },
        }
      : item;
  const root = model.containers.find((c) => !c.parent);
  return {
    ...model,
    containers: model.containers.map((c) =>
      c === root
        ? {
            ...c,
            states: c.states.map(move),
            transitions: c.transitions.map(move),
            decisions: c.decisions?.map(move),
            starts: c.starts?.map(move),
          }
        : c.parent === root?.id
          ? move(c)
          : c,
    ),
  };
}

/** Links that leave one step leave another instead (a review taking over). */
export function relink(model, from, to) {
  return {
    ...model,
    containers: model.containers.map((c) =>
      c.parent
        ? c
        : {
            ...c,
            handoffs: (c.handoffs ?? []).map((h) =>
              h.from === from ? { ...h, from: to } : h,
            ),
          },
    ),
  };
}

/** Reviews take one action's width plus the gap. */
export const REVIEW_ROOM = 352;

/** One line per point; blank lines dropped. */
export const linesOf = (text) =>
  (text ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** Names in a description that match known things (tools, objects). */
export function mentionsIn(text, known) {
  const lower = ` ${(text ?? "").toLowerCase()} `;
  return known.filter((item) => {
    const name = item.title.toLowerCase().trim();
    return name.length > 1 && new RegExp(`[^a-z0-9]${escape(name)}s?[^a-z0-9]`).test(lower);
  });
}
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "From the trigger to the end", for the process's summary line. */
export function summaryOf(draft) {
  const from = clean(draft.trigger);
  const to = clean(draft.done);
  if (from && to) return `From “${from}” to “${to}”.`;
  return "Not described yet.";
}

/** Put a review after an action: room is made in its row, and whatever the
 * action led to, the review leads to instead. */
export function withReview(model, actionId) {
  const root = model.containers.find((c) => !c.parent);
  const step = root?.transitions.find((t) => t.id === actionId);
  if (!step || root.transitions.some((t) => t.review && t.after === actionId))
    return model;
  const at = step.position ?? { x: 0, y: 0 };
  const id = `review-${actionId}`;
  const moved = relink(
    shiftAfter(model, at, REVIEW_ROOM),
    `transition:${actionId}`,
    `transition:${id}`,
  );
  return {
    ...moved,
    containers: moved.containers.map((c) =>
      c.parent
        ? c
        : {
            ...c,
            transitions: addReview(c.transitions, actionId, id, "").map((t) =>
              t.id === id
                ? {
                    ...t,
                    position: {
                      x: at.x + REVIEW_ROOM * rowDirection(at),
                      y: at.y,
                    },
                  }
                : t,
            ),
          },
    ),
  };
}

// What a step keeps when the map is rebuilt from the list.
const CARRIED = [
  "by",
  "agent",
  "ai",
  "automation",
  "automation_potential",
  "trigger",
  "owner",
  "inputs",
  "instructions",
  "description",
  "tools",
  "file",
  "notes",
  "mentions",
  "approval",
];
const fromList = (id) => /^step-/.test(id);
const processFromList = (id) => /^process-/.test(id);

/**
 * Rebuild the map from the list, keeping everything done on the map or in
 * later stages: each step's details and review, and anything drawn on the
 * map that isn't from the list (decisions, waits, extra steps and links).
 */
export function mergeLifecycle(previous, next) {
  if (!previous) return next;
  const old = previous.containers.find((c) => !c.parent);
  const fresh = next.containers.find((c) => !c.parent);
  if (!old || !fresh) return next;
  const states = [
    ...fresh.states,
    ...old.states.filter((s) => !fresh.states.some((f) => f.value === s.value)),
  ];
  const hasState = (value) => states.some((s) => s.value === value);
  const transitions = fresh.transitions.map((t) => {
    const before = old.transitions.find((o) => o.id === t.id);
    if (!before) return t;
    const kept = Object.fromEntries(
      CARRIED.filter((k) => k in before).map((k) => [k, before[k]]),
    );
    // A step joined up on the map (to a decision's answer, say) keeps it.
    const joined =
      before.from && hasState(before.from)
        ? {
            from: before.from,
            ...(before.when ? { when: before.when } : {}),
            ...(before.default ? { default: true } : {}),
          }
        : {};
    return { ...t, ...kept, ...joined };
  });
  const drawn = old.transitions.filter(
    (t) => !fromList(t.id) && !(t.review && t.after && fromList(t.after)),
  );
  const children = next.containers.filter((c) => c.parent === fresh.id);
  const keptChildren = previous.containers.filter(
    (c) => c.parent === old.id && !processFromList(c.id),
  );
  const ids = new Set([
    ...children.map((c) => `container:${c.id}`),
    ...keptChildren.map((c) => `container:${c.id}`),
    ...[...transitions, ...drawn].map((t) => `transition:${t.id}`),
    ...states.map((s) => `state:${s.value}`),
    ...(old.references ?? []).map((r) => `reference:${r.id}`),
  ]);
  let model = {
    ...next,
    containers: [
      {
        ...fresh,
        states,
        transitions: [...transitions, ...drawn],
        decisions: (old.decisions ?? []).map((d) =>
          d.at && !hasState(d.at) ? { ...d, at: null } : d,
        ),
        references: old.references ?? [],
        starts: [
          ...fresh.starts,
          ...(old.starts ?? []).filter((x) => x.id !== "start"),
        ],
        handoffs: [
          ...fresh.handoffs,
          ...(old.handoffs ?? []).filter(
            (h) => !/^next-/.test(h.id) && ids.has(h.from) && ids.has(h.to),
          ),
        ],
      },
      ...children,
      ...keptChildren,
      // Whatever is inside the processes on the map stays as it was.
      ...previous.containers.filter((c) => c.parent && c.parent !== old.id),
    ],
  };
  // Children from the list keep what was mapped inside them.
  model = {
    ...model,
    containers: model.containers.map((c) => {
      const before = previous.containers.find((o) => o.id === c.id);
      return c.parent === fresh.id && before && processFromList(c.id)
        ? { ...before, title: c.title, position: c.position, parent: c.parent }
        : c;
    }),
  };
  // Reviews from the Who stage go back after their actions.
  for (const r of old.transitions.filter(
    (t) => t.review && t.after && fromList(t.after),
  )) {
    if (!transitions.some((t) => t.id === r.after)) continue;
    model = withReview(model, r.after);
    model = {
      ...model,
      containers: model.containers.map((c) =>
        c.parent
          ? c
          : {
              ...c,
              transitions: c.transitions.map((t) =>
                t.id === r.id
                  ? { ...t, ...r, position: t.position, from: t.from, to: t.to }
                  : t,
              ),
            },
      ),
    };
  }
  return model;
}

/**
 * Changes made on the map that the list should show: a step renamed there,
 * or one deleted from the map. Compares the map before and after the change,
 * so lines typed since the map was last drawn are left alone.
 */
export function listFromMap(draft, before, after) {
  const find = (model, step) => {
    const root = model.containers.find((c) => !c.parent);
    return step.kind === "process"
      ? model.containers.find((c) => c.id === `process-${step.id}`)
      : root?.transitions.find((t) => t.id === `step-${step.id}`);
  };
  let changed = false;
  const steps = draft.steps.flatMap((step) => {
    const was = find(before, step);
    if (!was) return [step];
    const now = find(after, step);
    if (!now) {
      changed = true;
      return [];
    }
    if (now.title !== was.title) {
      changed = true;
      return [{ ...step, title: now.title }];
    }
    return [step];
  });
  return changed ? { ...draft, steps } : draft;
}
