// Add a step by describing it (Paper: "Workmap · add step with AI", ⑦).
// Someone clicks + then a spot on the map, or a line, and types one line.
// Their AI turns it into a draft: one or more steps, the statuses between
// them, and a review where the words ask for one. This module holds the
// parts both sides share: where the new step goes, the shape of the draft,
// and how a draft becomes steps on the map.

/** Where a new step goes. On empty map it stands alone. On a line it joins
 * the path: `from` is the status it starts from and `to` the status it
 * leads to; one of them may be new (`needs`), named by the AI. */
export function insertionFor(container, edgeId) {
  const alone = { from: null, to: null, needs: null, edge: null };
  if (!edgeId) return alone;
  const match = /^(.+):(in|out)$/.exec(edgeId);
  if (!match) return alone;
  const [, id, side] = match;
  const t = (container.transitions ?? []).find((x) => x.id === id);
  if (!t) return alone;
  // The line from an action into its review isn't a path between statuses.
  if (side === "in" && t.after && t.review) return alone;
  if (side === "in" && t.from != null)
    return { from: t.from, to: null, needs: "after", edge: { id: t.id, side } };
  if (side === "out" && t.to != null)
    return { from: null, to: t.to, needs: "before", edge: { id: t.id, side } };
  return alone;
}

/** What the AI sends back. Kept small so any model can follow it. */
export const draftSchema = {
  type: "object",
  additionalProperties: false,
  required: ["why", "status_before", "steps"],
  properties: {
    why: {
      type: "string",
      description: "One short sentence: why these steps and types.",
    },
    status_before: {
      type: ["string", "null"],
      description:
        "Only when asked: the status the work is in just before the new step.",
    },
    steps: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "kind",
          "title",
          "who",
          "by",
          "agent",
          "tools",
          "inputs",
          "outputs",
          "instructions",
          "status_after",
        ],
        properties: {
          kind: { type: "string", enum: ["action", "review"] },
          title: {
            type: "string",
            description: "Verb first, under 8 words, e.g. 'Email the customer'.",
          },
          who: { type: ["string", "null"], enum: ["human", "ai", null] },
          by: {
            type: ["string", "null"],
            description: "ID of the person or area who does it (human).",
          },
          agent: {
            type: ["string", "null"],
            description: "ID of the agent that does it (ai).",
          },
          tools: { type: "array", items: { type: "string" } },
          inputs: { type: "array", items: { type: "string" } },
          outputs: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["object", "state"],
              properties: {
                object: { type: "string" },
                state: { type: ["string", "null"] },
              },
            },
          },
          instructions: {
            type: "string",
            description: "What happens, in the describer's words, tidied.",
          },
          status_after: {
            type: ["string", "null"],
            description:
              "The status the work is in after this step. Null for a review.",
          },
        },
      },
    },
  },
};

const text = (value) => (typeof value === "string" ? value.trim() : "");

/** The draft with anything the folder doesn't have taken out: unknown
 * people, agents, tools and objects are dropped rather than failing the
 * save later. `catalogue` lists the IDs that exist. */
export function cleanDraft(raw, catalogue) {
  const has = (list, id) => typeof id === "string" && list.includes(id);
  const steps = (Array.isArray(raw?.steps) ? raw.steps : [])
    .slice(0, 4)
    .map((s) => ({
      kind: s?.kind === "review" ? "review" : "action",
      title: text(s?.title).slice(0, 120),
      who: s?.who === "human" || s?.who === "ai" ? s.who : null,
      by: has(catalogue.doers, s?.by) ? s.by : null,
      agent: has(catalogue.agents, s?.agent) ? s.agent : null,
      tools: [...new Set((s?.tools ?? []).filter((id) => has(catalogue.tools, id)))],
      inputs: [...new Set((s?.inputs ?? []).filter((id) => has(catalogue.objects, id)))],
      outputs: (s?.outputs ?? [])
        .filter(
          (o, i, all) =>
            has(catalogue.objects, o?.object) &&
            o.object !== catalogue.mapObject &&
            all.findIndex((x) => x?.object === o.object) === i,
        )
        .map((o) => ({ object: o.object, ...(text(o.state) ? { state: text(o.state) } : {}) })),
      instructions: text(s?.instructions),
      status_after: text(s?.status_after) || null,
    }))
    .filter((s) => s.title);
  // A review checks the action before it: one leading the list is an action.
  for (let i = 0; i < steps.length; i++)
    if (steps[i].kind === "review" && (i === 0 || steps[i - 1].kind === "review"))
      steps[i].kind = "action";
  return {
    why: text(raw?.why),
    status_before: text(raw?.status_before) || null,
    steps,
  };
}

/** The draft as steps on the map. Returns the new container and the IDs of
 * what was added (to ring them until they're kept). `makeId` gives new step
 * IDs; `allowed` lists the statuses the map may use when its object's
 * status is a fixed list (null when any status is fine). */
export function applyDraft(container, draft, { insertion, position, makeId, allowed = null }) {
  const states = [...(container.states ?? [])];
  let transitions = [...(container.transitions ?? [])];
  const added = { transitions: [], states: [] };
  const usable = (label) => !allowed || allowed.includes(label);
  // A status by its name: one already on the map, or a new one.
  const status = (label, at) => {
    if (!label) return null;
    const found = states.find(
      (s) => s.value.toLowerCase() === label.toLowerCase() || s.label.toLowerCase() === label.toLowerCase(),
    );
    if (found) return found.value;
    if (!usable(label)) return null;
    states.push({ value: label, label, initial: false, terminal: false, ...(at ? { position: at } : {}) });
    added.states.push(label);
    return label;
  };
  const at = (dx, dy = 0) => (position ? { x: position.x + dx, y: position.y + dy } : undefined);
  const { steps } = draft;
  // Make room: on a line, everything to the right moves over by the width
  // of what's added, so the new steps don't land on the next card.
  const STEP = 384;
  const width = steps.filter((s) => s.kind === "action").length * STEP + steps.filter((s) => s.kind === "review").length * 352;
  const shift = (p) =>
    insertion.edge && position && p && p.x > position.x - 16 ? { ...p, x: p.x + width } : p;
  if (insertion.edge && position) {
    for (const s of states) if (s.position) s.position = shift(s.position);
    transitions = transitions.map((t) => (t.position ? { ...t, position: shift(t.position) } : t));
  }
  const moved = (list) => list?.map((x) => (x.position ? { ...x, position: shift(x.position) } : x));
  let from = insertion.from;
  if (insertion.needs === "before") from = status(draft.status_before ?? `Before ${steps[0].title.toLowerCase()}`, at(-STEP / 2 + 32, 48));
  let x = 0;
  let lastAction = null;
  steps.forEach((s, i) => {
    const last = i === steps.length - 1;
    const id = makeId();
    const human = s.who === "human";
    const step = {
      id,
      title: s.title,
      from: s.kind === "review" ? null : from,
      to: null,
      action: null,
      step: null,
      trigger: s.who === "ai" && s.kind !== "review" ? "automatic" : "manual",
      notes: "",
      ...(s.who === "ai" && s.kind !== "review" ? { automation: "automated" } : human && s.kind !== "review" ? { automation: "manual" } : {}),
      ...(human && s.by ? { by: s.by } : {}),
      ...(s.who === "ai" && s.agent ? { agent: s.agent } : {}),
      ...(s.tools.length ? { tools: s.tools } : {}),
      ...(s.inputs.length ? { inputs: s.inputs } : {}),
      ...(s.outputs.length ? { outputs: s.outputs } : {}),
      ...(s.instructions ? { description: s.instructions } : {}),
      ...(position ? { position: at(x) } : {}),
    };
    if (s.kind === "review") {
      step.after = lastAction.id;
      step.review = {};
      // The review stands where its action led; the action now leads to it.
      step.to = lastAction.to;
      lastAction.to = null;
    } else lastAction = step;
    // Where this step leads: the next status on the path, the one the line
    // went to, or a new one named by the AI.
    if (s.kind === "action") {
      const reviewNext = steps[i + 1]?.kind === "review";
      const endsPath = last || (reviewNext && i + 1 === steps.length - 1);
      const after =
        endsPath && insertion.to
          ? insertion.to
          : endsPath && !insertion.edge
            ? null
            : status(s.status_after ?? `${s.title} done`, at(x + STEP - 64, 48));
      // A step must move the work on: never back to where it started.
      step.to = after && after !== step.from ? after : null;
      if (step.to) from = step.to;
    }
    transitions.push(step);
    added.transitions.push(id);
    x += s.kind === "review" ? 352 : STEP;
  });
  // Join the path back up: the step after the line now starts from where
  // the new steps end, or the step before it now leads into them.
  const first = transitions.find((t) => t.id === added.transitions[0]);
  const edge = transitions.find((t) => t.id === insertion.edge?.id);
  // Only join up when the path still moves on: the step after the line
  // can't start where it ends, nor the step before end where it starts.
  if (insertion.edge?.side === "in" && from && from !== insertion.from && from !== edge?.to) {
    transitions = transitions.map((t) => {
      if (t.id !== insertion.edge.id) return t;
      const next = { ...t, from };
      // An answer to a decision now leads to the first new step.
      for (const key of ["when", "default", "optional"])
        if (key in t) {
          first[key] = t[key];
          delete next[key];
        }
      return next;
    });
  } else if (insertion.edge?.side === "out" && first.from && first.from !== edge?.from) {
    transitions = transitions.map((t) => (t.id === insertion.edge.id ? { ...t, to: first.from } : t));
  }
  return {
    container: {
      ...container,
      states,
      transitions,
      ...(container.decisions ? { decisions: moved(container.decisions) } : {}),
      ...(container.starts ? { starts: moved(container.starts) } : {}),
      ...(container.references ? { references: moved(container.references) } : {}),
    },
    added,
  };
}
