import { validateStarts } from "./process-starts.mjs";
import { checkSummary } from "./step-files.mjs";
// Kept in step with src/features/processes/step-model.mjs.
const AI_APPS = ["Claude Code", "Codex", "Claude"];
const REVIEW_VIA = ["slack", "email", "tool", "in-person"];
// Lifecycle definitions reference the ontology; they never execute actions.
// `tools` are the company's tool records; a step may name the tools it uses.
// `people`, `groups` and `agents` resolve who does or approves a step and who
// can start the workflow.
export function compileLifecycle(
  process,
  objects,
  actions,
  processes = [],
  tools = [],
  { people = [], groups = [], agents = [] } = {},
) {
  const check = (ok, message) => {
    if (!ok) throw new Error(`${process.source}: lifecycle ${message}`);
  };
  const text = (v) => typeof v === "string" && v.trim().length > 0;
  const list = (v, label) => {
    check(Array.isArray(v), `${label} must be a list`);
    return v;
  };
  const unique = (xs, label) =>
    check(new Set(xs).size === xs.length, `duplicate ${label}`);
  const model = process.lifecycle ?? {
    version: 1,
    notes: "Lifecycle not mapped yet. The procedure is preserved separately.",
    containers: [],
  };
  check(model && model.version === 1, "unsupported version");
  check(typeof model.notes === "string", "notes must be text");
  const containers = list(model.containers, "containers");
  unique(
    containers.map((c) => c.id),
    "container ID",
  );
  const position = (item) => {
    if (item.position !== undefined)
      check(
        item.position &&
          Number.isFinite(item.position.x) &&
          Number.isFinite(item.position.y) &&
          Math.abs(item.position.x) <= 1000000 &&
          Math.abs(item.position.y) <= 1000000,
        "canvas position must contain finite x/y coordinates within the canvas",
      );
  };
  const bindings = new Set();
  const compiled = containers.map((c) => {
    check(
      text(c.id) && /^[a-z][a-z0-9.-]*$/.test(c.id) && text(c.title),
      "container needs a stable ID and title",
    );
    position(c);
    check(typeof c.notes === "string", "container notes must be text");
    // A sub-process can name its own area and owner. Both optional.
    if (c.group != null)
      check(groups.some((g) => g.id === c.group), `unknown area ${c.group} on “${c.title}”`);
    if (c.owner != null)
      check(people.some((p) => p.id === c.owner), `unknown owner ${c.owner} on “${c.title}”`);
    check(
      c.parent === null || containers.some((p) => p.id === c.parent),
      `unknown parent ${c.parent}`,
    );
    const ancestry = new Set([c.id]);
    let parent = c.parent;
    while (parent) {
      check(!ancestry.has(parent), "container hierarchy contains a cycle");
      ancestry.add(parent);
      parent = containers.find((p) => p.id === parent)?.parent;
    }
    const object = objects.find((o) => o.id === c.object);
    check(c.object === null || object, `unknown object ${c.object}`);
    const property = object?.properties.find((p) => p.id === c.state_property);
    check(
      c.state_property === null || property,
      `unknown state property ${c.state_property}`,
    );
    if (property) {
      check(
        ["text", "enum"].includes(property.type),
        "state property must be text or enum",
      );
      const binding = `${c.object}/${c.state_property}`;
      check(
        !bindings.has(binding),
        "each object/state property needs a single container",
      );
      bindings.add(binding);
    }
    const references = list(c.references ?? [], "process references");
    unique(
      references.map((r) => r.id),
      "process reference ID",
    );
    for (const r of references) {
      check(
        text(r.id) && /^[a-z][a-z0-9.-]*$/.test(r.id),
        "process reference needs a stable ID",
      );
      check(
        processes.some((p) => p.id === r.process),
        `unknown referenced process ${r.process}`,
      );
      position(r);
    }
    const nodeIds = new Set([
      ...references.map((r) => `reference:${r.id}`),
      ...containers
        .filter((item) => item.parent === c.id)
        .map((item) => `container:${item.id}`),
    ]);
    const handoffs = list(c.handoffs ?? [], "process handoffs");
    unique(
      handoffs.map((h) => h.id),
      "handoff ID",
    );
    // A process can also lead into, or out of, a step or a state on the
    // same map, and one step can lead straight to the next: the order of a
    // map where processes and steps mix. Such a link may have no title.
    const steps = new Set(
      (c.transitions ?? []).map((t) => `transition:${t.id}`),
    );
    const stepIds = new Set([
      ...steps,
      ...(c.states ?? []).map((s) => `state:${s.value}`),
    ]);
    for (const h of handoffs) {
      check(
        text(h.id) && typeof h.title === "string",
        "handoff needs ID and title",
      );
      check(
        h.from !== h.to &&
          ((nodeIds.has(h.from) && nodeIds.has(h.to)) ||
            (nodeIds.has(h.from) && stepIds.has(h.to)) ||
            (stepIds.has(h.from) && nodeIds.has(h.to)) ||
            (steps.has(h.from) && steps.has(h.to))),
        "handoff must connect two processes in this map",
      );
      check(
        ["handoff", "feedback", "information"].includes(h.kind),
        "invalid handoff kind",
      );
      check(
        h.object === null || objects.some((o) => o.id === h.object),
        "unknown handoff object",
      );
      check(typeof h.notes === "string", "handoff notes must be text");
    }
    const states = list(c.states, "states");
    unique(
      states.map((s) => s.value),
      "state value",
    );
    for (const s of states) {
      position(s);
      check(text(s.value) && text(s.label), "state needs value and label");
      check(
        typeof s.initial === "boolean" && typeof s.terminal === "boolean",
        "state flags must be boolean",
      );
      if (s.stopped !== undefined)
        check(
          typeof s.stopped === "boolean" && (!s.stopped || s.terminal),
          `only an end state can be stopped (${s.value})`,
        );
      if (property?.type === "enum")
        check(
          property.options.includes(s.value),
          `state ${s.value} is not an allowed value of ${c.state_property}`,
        );
    }
    const transitions = list(c.transitions, "transitions");
    unique(
      transitions.map((t) => t.id),
      "transition ID",
    );
    for (const t of transitions) {
      position(t);
      if (t.handles !== undefined) {
        check(
          t.handles &&
            typeof t.handles === "object" &&
            !Array.isArray(t.handles),
          "connection handles must be an object",
        );
        for (const [edge, sides] of Object.entries(t.handles))
          check(
            ["input", "output"].includes(edge) &&
              Array.isArray(sides) &&
              sides.length === 2 &&
              sides.every((side) =>
                ["left", "right", "top", "bottom"].includes(side),
              ),
            "invalid connection handle side",
          );
      }
      check(text(t.id) && text(t.title), "transition needs ID and title");
      const mentions = list(t.mentions ?? [], "object mentions");
      unique(
        mentions.map((m) => m.label?.toLowerCase()),
        "object mention label",
      );
      for (const m of mentions) {
        check(
          objects.some((o) => o.id === m.object),
          `unknown mentioned object ${m.object}`,
        );
        check(
          text(m.label) &&
            t.title.toLowerCase().includes(m.label.toLowerCase()),
          "object mention label must appear in action title",
        );
      }
      check(
        (t.from === null || states.some((s) => s.value === t.from)) &&
          (t.to === null || states.some((s) => s.value === t.to)),
        "transition references a missing state",
      );
      check(
        t.from === null || t.to === null || t.from !== t.to,
        "transition must change state",
      );
      check(
        !states.find((s) => s.value === t.from)?.terminal,
        "terminal state cannot have outgoing transitions",
      );
      check(
        ["manual", "automatic", "external"].includes(t.trigger),
        "invalid transition trigger",
      );
      check(typeof t.notes === "string", "transition notes must be text");
      if (t.tools !== undefined) {
        const used = list(t.tools, "step tools");
        unique(used, "step tool");
        for (const id of used)
          check(
            tools.some((tool) => tool.id === id),
            `unknown tool ${id} on “${t.title}”`,
          );
      }
      check(
        t.step === null || (process.steps ?? []).includes(t.step),
        `unknown step ${t.step}`,
      );
      // How the step is done (manual, AI-assisted or automated) and what it
      // could become. Optional; an automatic step is automated.
      const levels = ["manual", "assisted", "automated"];
      if (t.automation != null) {
        check(levels.includes(t.automation), `invalid automation “${t.automation}” on “${t.title}”`);
        check(
          (t.automation === "automated") === (t.trigger === "automatic"),
          `“${t.title}” is ${t.automation} but its trigger is ${t.trigger}; automated steps are automatic`,
        );
      }
      if (t.automation_potential != null)
        check(
          levels.includes(t.automation_potential),
          `invalid automation_potential “${t.automation_potential}” on “${t.title}”`,
        );
      // How to do the step well: short lines of text.
      if (t.instructions !== undefined)
        check(
          Array.isArray(t.instructions) &&
            t.instructions.every((line) => typeof line === "string" && line.trim()),
          `instructions on “${t.title}” must be a list of short lines`,
        );
      // The one file the step follows (inside the folder; Workmap checks it
      // exists when the map is built) and a summary made from it for people.
      if (t.file != null)
        check(
          typeof t.file === "string" && t.file.trim() && !t.file.includes(".."),
          `file on “${t.title}” must be a path inside the folder`,
        );
      if (t.summary !== undefined) {
        check(t.file != null, `summary on “${t.title}” needs a file to be made from`);
        checkSummary(t.summary, t.title);
      }
      // Who does it (a person), which agent runs or helps with it, and who has
      // to approve it first. All optional.
      // A human is a person or an area; AI is an agent, or a skill or an AI
      // app it runs in directly.
      if (t.by != null)
        check(
          people.some((x) => x.id === t.by) || groups.some((x) => x.id === t.by),
          `unknown person or area ${t.by} on “${t.title}”`,
        );
      if (t.agent != null)
        check(agents.some((x) => x.id === t.agent), `unknown agent ${t.agent} on “${t.title}”`);
      if (t.ai != null)
        check(
          AI_APPS.includes(t.ai) || tools.some((x) => x.id === t.ai),
          `unknown skill or AI app ${t.ai} on “${t.title}”`,
        );
      // A review follows the action it checks, in the same map, and says
      // where it's asked, what to check and what each answer looks like.
      if (t.after !== undefined) {
        check(
          t.after !== t.id && c.transitions.some((x) => x.id === t.after && !x.review),
          `“${t.title}” follows a step that isn't on this map`,
        );
        check(t.from === null, `“${t.title}” follows an action, so it starts from no state`);
        check(
          c.transitions.filter((x) => x.after === t.after).length === 1,
          `more than one review after the same step`,
        );
      }
      if (t.review !== undefined) {
        const r = t.review;
        check(r && typeof r === "object" && !Array.isArray(r), `review on “${t.title}” must be a set of fields`);
        if (r.via !== undefined)
          check(REVIEW_VIA.includes(r.via), `review channel on “${t.title}” must be one of ${REVIEW_VIA.join(", ")}`);
        for (const key of ["where", "approved", "changes"])
          if (r[key] !== undefined) check(typeof r[key] === "string", `review ${key} on “${t.title}” must be text`);
        if (r.checks !== undefined)
          check(
            Array.isArray(r.checks) && r.checks.every((line) => typeof line === "string"),
            `review checks on “${t.title}” must be a list of short lines`,
          );
      }
      if (t.approval != null)
        check(people.some((x) => x.id === t.approval), `unknown approver ${t.approval} on “${t.title}”`);
      // Who answers for it: a person or a department. Optional.
      if (t.owner != null)
        check(
          people.some((x) => x.id === t.owner) || groups.some((x) => x.id === t.owner),
          `unknown owner ${t.owner} on “${t.title}”`,
        );
      // The objects the step reads. Optional.
      if (t.inputs !== undefined) {
        const used = list(t.inputs, "step inputs");
        unique(used, "step input");
        for (const id of used)
          check(objects.some((o) => o.id === id), `unknown input object ${id} on “${t.title}”`);
      }
      // Other objects the step makes or changes, each with the state it
      // leaves them in. The map's own object moves by `to`. Optional.
      if (t.outputs !== undefined) {
        const made = list(t.outputs, "step outputs");
        unique(made.map((o) => o?.object), "step output");
        for (const o of made) {
          check(o && typeof o === "object" && !Array.isArray(o), `outputs on “${t.title}” must be objects with a state`);
          check(objects.some((x) => x.id === o.object), `unknown output object ${o.object} on “${t.title}”`);
          check(o.object !== c.object, `the map's own object moves by \`to\`, not outputs, on “${t.title}”`);
          check(o.state == null || text(o.state), `output state on “${t.title}” must be text`);
        }
      }
      const action = actions.find((a) => a.id === t.action);
      check(t.action === null || action, `unknown action ${t.action}`);
      if (action) {
        check(
          property && action.object === c.object,
          "action must target the container object and a bound state property",
        );
        check(
          t.to === null ||
            action.effects.some(
              (e) => e.property === c.state_property && e.set === t.to,
            ),
          `action ${t.action} does not set ${c.state_property} to ${t.to}`,
        );
        check(
          t.from === null ||
            action.preconditions
              .filter((p) => p.property === c.state_property)
              .every((p) => p.equals === t.from),
          `action ${t.action} precondition conflicts with input state ${t.from}`,
        );
      }
      check(
        t.trigger !== "external" || t.action === null,
        "external transitions cannot bind a platform action",
      );
      // When the step runs: its answer to a decision (Yes, No), or what sets
      // off an optional extra.
      if (t.when !== undefined)
        check(typeof t.when === "string" && t.when.trim(), `when on “${t.title}” must be text`);
      for (const flag of ["default", "optional"])
        if (t[flag] !== undefined)
          check(typeof t[flag] === "boolean", `${flag} on “${t.title}” must be true or false`);
      check(!(t.default && t.optional), `“${t.title}” can't be both the default path and optional`);
    }
    // Decisions: one question at a state, answered by the steps leaving it.
    // Sticky notes: free text anywhere on the map, connected to nothing.
    const stickies = list(c.stickies ?? [], "sticky notes");
    unique(stickies.map((s) => s.id), "sticky note ID");
    for (const s of stickies) {
      check(text(s.id) && /^[a-z][a-z0-9.-]*$/.test(s.id), "sticky note needs a stable ID");
      check(typeof s.text === "string" && s.text.length <= 2000, "sticky note text must be up to 2,000 characters");
      check(s.color === undefined || ["yellow", "pink", "blue", "green"].includes(s.color), "invalid sticky note colour");
      position(s);
    }
    const decisions = list(c.decisions ?? [], "decisions");
    unique(decisions.map((d) => d.id), "decision ID");
    unique(
      decisions.filter((d) => d.at != null).map((d) => d.at),
      "decision state (one decision per state)",
    );
    for (const d of decisions) {
      check(
        text(d.id) && /^[a-z][a-z0-9.-]*$/.test(d.id) && text(d.question),
        "decision needs a stable ID and a question",
      );
      // Not connected yet is fine while drafting.
      const at = d.at == null ? null : states.find((s) => s.value === d.at);
      check(d.at == null || at, `decision “${d.question}” is at unknown state ${d.at}`);
      check(!at?.terminal, `decision “${d.question}” can't be at a completion state`);
      if (d.answers !== undefined) {
        check(
          Array.isArray(d.answers) && d.answers.every((a) => text(a)),
          `answers on “${d.question}” must be a list of short answers`,
        );
        unique(d.answers, `answer on “${d.question}”`);
      }
      position(d);
      if (d.decided_by != null)
        check(["agent", "person"].includes(d.decided_by), `decided_by on “${d.question}” must be agent or person`);
      if (d.who != null)
        check(
          (d.decided_by === "person" ? people : agents).some((x) => x.id === d.who),
          `unknown ${d.decided_by === "person" ? "person" : "agent"} ${d.who} deciding “${d.question}”`,
        );
      if (d.from !== undefined) check(typeof d.from === "string", `from on “${d.question}” must be text`);
      if (d.source !== undefined)
        check(["written", "file", "agent"].includes(d.source), `source on “${d.question}” must be written, file or agent`);
      if (d.skill != null) check(typeof d.skill === "string" && d.skill.trim(), `skill on “${d.question}” must be a skill's ID`);
      if (d.note !== undefined) check(typeof d.note === "string", `note on “${d.question}” must be text`);
      if (d.ask !== undefined) {
        check(
          d.ask && Number.isInteger(d.ask.below) && d.ask.below > 0 && d.ask.below < 100,
          `“if unsure” on “${d.question}” needs a percentage between 1 and 99`,
        );
        check(
          d.ask.who == null || people.some((x) => x.id === d.ask.who) || groups.some((x) => x.id === d.ask.who),
          `unknown person or area ${d.ask.who} picking when unsure on “${d.question}”`,
        );
      }
      // Like a step, a decision can follow a file (where the question comes
      // from), with a summary made from it.
      if (d.file != null)
        check(
          typeof d.file === "string" && d.file.trim() && !d.file.includes(".."),
          `file on “${d.question}” must be a path inside the folder`,
        );
      if (d.summary !== undefined) {
        check(d.file != null, `summary on “${d.question}” needs a file to be made from`);
        checkSummary(d.summary, d.question);
      }
      const paths = transitions.filter((t) => t.from === d.at && !t.optional);
      check(
        paths.filter((t) => t.default).length <= 1,
        `decision “${d.question}” has more than one default path`,
      );
    }
    const starts = c.starts ?? [];
    // Codes (A4, S2, D1, T1) name nodes in chat and files: a letter for the
    // kind and a number, unique within this map. Given on save.
    for (const [items, letter, label] of [
      [starts, "T", "trigger"],
      [states, "S", "state"],
      [transitions, "A", "step"],
      [decisions, "D", "decision"],
    ]) {
      const codes = items.filter((x) => x.code !== undefined).map((x) => x.code);
      for (const code of codes)
        check(
          typeof code === "string" && new RegExp(`^${letter}[1-9]\\d*$`).test(code),
          `${label} code ${code} must be ${letter} and a number`,
        );
      unique(codes, `${label} code`);
    }
    if (c.last_codes !== undefined)
      check(
        c.last_codes &&
          typeof c.last_codes === "object" &&
          Object.entries(c.last_codes).every(
            ([k, v]) => ["T", "S", "A", "D"].includes(k) && Number.isInteger(v) && v >= 0,
          ),
        "last_codes must give a highest number for T, S, A or D",
      );
    validateStarts(starts, {
      check,
      position,
      states,
      transitions,
      nodeIds,
      objects,
      processes,
      processId: process.id,
      people,
      groups,
      tools,
    });
    const issues = [];
    for (const start of starts) {
      if (!start.target)
        issues.push("Connect the Start element to a state, action or process.");
      if (
        ["schedule", "object-change", "process", "external"].includes(
          start.event.kind,
        )
      )
        issues.push(
          "Start event is a definition; no event listener or scheduler is connected.",
        );
    }
    const composition =
      references.length > 0 || containers.some((item) => item.parent === c.id);
    if (!composition || states.length || transitions.length) {
      if (!object) issues.push("Choose the process object.");
      if (!property) issues.push("Choose its state property.");
      if (!states.length) issues.push("Define the possible states.");
    }
    if (
      states.length &&
      !starts.some((s) => s.target) &&
      !states.some((s) => s.initial)
    )
      issues.push("Mark an initial state.");
    if (states.length && !states.some((s) => s.terminal))
      issues.push(
        "Mark a completion state, or document a continuous lifecycle in the notes.",
      );
    if (states.length > 1 && !transitions.length)
      issues.push("Define the state transitions.");
    const reached = new Set([
      ...states.filter((s) => s.initial).map((s) => s.value),
      ...starts.flatMap((s) =>
        s.target?.startsWith("state:") ? [s.target.slice(6)] : [],
      ),
      ...starts.flatMap((s) => {
        const action = transitions.find(
          (t) => `transition:${t.id}` === s.target,
        );
        return action?.from === null && action.to !== null ? [action.to] : [];
      }),
    ]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const t of transitions)
        if (
          t.from !== null &&
          t.to !== null &&
          reached.has(t.from) &&
          !reached.has(t.to)
        ) {
          reached.add(t.to);
          changed = true;
        }
    }
    for (const s of states)
      if (!reached.has(s.value))
        issues.push(
          `State “${s.label}” is not reachable from an initial state.`,
        );
    for (const t of transitions) {
      if (
        (t.from === null &&
          !starts.some((s) => s.target === `transition:${t.id}`)) ||
        t.to === null
      )
        issues.push(`Connect “${t.title}” to its input and output states.`);
      if (!t.action && t.trigger !== "external")
        issues.push(`Connect “${t.title}” to an ontology action.`);
      const action = actions.find((a) => a.id === t.action);
      if (
        action &&
        t.from !== null &&
        !action.preconditions.some(
          (p) => p.property === c.state_property && p.equals === t.from,
        )
      )
        issues.push(
          `“${t.title}” has no action precondition restricting its input state.`,
        );
      if (t.trigger === "automatic")
        issues.push(
          `“${t.title}” proposes automation; no executor is connected.`,
        );
      if (t.trigger === "external")
        issues.push(`“${t.title}” needs an external change-log source.`);
    }
    for (const d of c.decisions ?? [])
      if (d.at == null) issues.push(`Connect a state into “${d.question}”.`);
    for (const d of c.decisions ?? [])
      for (const t of transitions)
        if (t.from === d.at && !t.optional && !t.when && !t.default)
          issues.push(`Say which answer to “${d.question}” leads to “${t.title}”.`);
    return { ...c, issues };
  });
  return { version: 1, notes: model.notes, containers: compiled };
}
