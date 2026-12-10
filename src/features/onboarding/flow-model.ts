// The high-level flow: the few big steps a business (or department, person
// or project) goes through, who looks after each, and what happens inside
// each one. Claude Code reads each description and sends back the steps it
// found and how well it now understands the step (an "insight").

export type UsingFor = "business" | "department" | "work" | "project";
export const usingForValues: UsingFor[] = [
  "business",
  "department",
  "work",
  "project",
];

export type FollowUp = { question: string; answer: string };
/** One message in a step's conversation with Claude. */
export type ChatEntry = { id: string; role: "user" | "assistant"; text: string };
export type FlowStep = {
  id: string;
  title: string;
  note: string;
  // Departments (or "Me") that look after this step.
  owners: string[];
  // The person's own description of what happens in it.
  answer: string;
  followUps: FollowUp[];
  // The conversation about this step: the person's messages and Claude's
  // replies, oldest first.
  chat: ChatEntry[];
  // Bumped each time the description changes, so Claude Code knows which
  // insight is current.
  revision: number;
  // Set from the step's screen: "later" brings it back after the others,
  // "skipped" maps it as it stands and stops asking.
  parked?: Parked;
};
export type Parked = "later" | "skipped";
export type SubStep = { title: string; who?: string; tools?: string[] };
export type StepInsight = {
  revision: number;
  inside: SubStep[];
  // 0 just a name … 4 clear.
  confidence: number;
  summary?: string;
  // Claude Code's next question about this step.
  question?: string;
  // What Claude says back in the conversation.
  reply?: string;
  followUp?: { question: string; options: string[] };
  found?: { people?: string[]; records?: string[]; tools?: string[] };
};
export type Insights = Record<string, StepInsight>;
export type OtherProcess = { title: string; ticked: boolean };
export type FlowSuggestion = { title: string; note?: string };

export const maxFlowSteps = 8;
export const maxDepartments = 12;
const clean = (value: string, max: number) =>
  value.trim().replace(/\s+/g, " ").slice(0, max);
const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The wording for each kind of Workmap. */
export function flowCopy(usingFor: UsingFor, name: string) {
  const n = name.trim() || "your business";
  switch (usingFor) {
    case "department":
      return {
        title: `What does ${n} do, step by step?`,
        help: "Big steps only, like you’d explain it to someone joining the team.",
        subject: `In ${n} we`,
        departments: `Which teams or roles are in ${n}?`,
        departmentsHelp:
          "The groups of people who do the work, like Account managers or Support. Tick the ones that fit and add any we missed.",
        owners: "Who looks after each step?",
        ownersHelp:
          "Teams or roles in the department. Drag one onto each step, or tap one and then a step.",
        teamWord: "team",
      };
    case "work":
      return {
        title: "How does your work flow, step by step?",
        help: "Big steps only, from a new piece of work arriving to it being done.",
        subject: "I",
        departments: "Who do you work with?",
        departmentsHelp:
          "You, plus anyone you hand work to or get work from, like your manager, a colleague or a client.",
        owners: "Who looks after each step?",
        ownersHelp:
          "Doing it all yourself? Use “Me”. Add anyone you hand work to.",
        teamWord: "person",
      };
    case "project":
      return {
        title: `What are the big stages of ${n}?`,
        help: "Big stages only, from kick-off to done.",
        subject: `In ${n} we`,
        departments: `Which teams work on ${n}?`,
        departmentsHelp:
          "The teams or people on the project, like Design, Build or the client. Tick the ones that fit and add any we missed.",
        owners: "Who looks after each stage?",
        ownersHelp:
          "Teams or people on the project. Drag one onto each stage, or tap one and then a stage.",
        teamWord: "team",
      };
    default:
      return {
        title: `How does ${n} make money, step by step?`,
        help: "Big steps only, from making what you sell to keeping customers coming back. A publisher designs a book, markets it, sells it online, prints it, ships it and brings readers back.",
        subject: `At ${n} we`,
        departments: `Which departments does ${n} have?`,
        departmentsHelp:
          "Or teams, like Kitchen and Shop. A small business might just have one or two, or only you. Tick the ones that fit and add any we missed.",
        owners: "Who looks after each step?",
        ownersHelp:
          "These are your departments. Drag one onto each step, or tap one and then a step.",
        teamWord: "department",
      };
  }
}

// "Buy ingredients" → "buy ingredients"; keeps acronyms like "VAT".
export function lowerFirst(title: string) {
  const [first, ...rest] = title.trim().split(" ");
  if (!first) return "";
  const word =
    first.length > 1 && first === first.toUpperCase()
      ? first
      : first.charAt(0).toLowerCase() + first.slice(1);
  return [word, ...rest].join(" ");
}

/** "At Crumb & Co we buy ingredients, bake bread, sell it and get paid." */
export function storySentence(
  usingFor: UsingFor,
  name: string,
  flow: FlowStep[],
) {
  const parts = flow.map((s) => lowerFirst(s.title)).filter(Boolean);
  if (!parts.length) return "";
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  return `${flowCopy(usingFor, name).subject} ${list}.`;
}

function nextId(flow: FlowStep[]) {
  const n = Math.max(0, ...flow.map((s) => Number(s.id.slice(1)) || 0));
  return `s${n + 1}`;
}

export function newStep(flow: FlowStep[], title: string, note = ""): FlowStep {
  return {
    id: nextId(flow),
    title: clean(title, 60),
    note: clean(note, 80),
    owners: [],
    answer: "",
    followUps: [],
    chat: [],
    revision: 0,
  };
}

/** Add a step at the end; a duplicate or a full flow is ignored. */
export function addStep(flow: FlowStep[], title: string, note = "") {
  const t = clean(title, 60);
  if (!t || flow.length >= maxFlowSteps || flow.some((s) => same(s.title, t)))
    return flow;
  return [...flow, newStep(flow, t, note)];
}
export function renameStep(flow: FlowStep[], id: string, title: string) {
  const t = clean(title, 60);
  if (!t) return flow;
  return flow.map((s) => (s.id === id ? { ...s, title: t } : s));
}
export function setNote(flow: FlowStep[], id: string, note: string) {
  return flow.map((s) => (s.id === id ? { ...s, note: note.slice(0, 80) } : s));
}
export function removeStep(flow: FlowStep[], id: string) {
  return flow.filter((s) => s.id !== id);
}
export function moveStep(flow: FlowStep[], id: string, by: -1 | 1) {
  const at = flow.findIndex((s) => s.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= flow.length) return flow;
  const next = [...flow];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

/** Suggested steps not yet in the flow. */
export function flowSuggestions(flow: FlowStep[], suggested: FlowSuggestion[]) {
  return suggested.filter(
    (s) => s.title.trim() && !flow.some((f) => same(f.title, s.title)),
  );
}

/** How many of Claude Code's suggested steps the flow starts with. */
export const startingSteps = 6;
/** Starting flow: Claude Code's first six suggestions; the rest are offered. */
export function startingFlow(suggested: FlowSuggestion[]): FlowStep[] {
  let flow: FlowStep[] = [];
  for (const s of suggested.slice(0, startingSteps))
    flow = addStep(flow, s.title, s.note);
  return flow;
}

// Departments --------------------------------------------------------------

export const me = "Me";
export function startingDepartments(usingFor: UsingFor, suggested: string[]) {
  // Someone mapping their own work starts with themselves; otherwise
  // Claude Code's suggestions start ticked and "Me" is offered.
  let list: string[] = usingFor === "work" ? [me] : [];
  for (const d of suggested) list = addDepartment(list, d);
  return list;
}
export function addDepartment(list: string[], name: string) {
  const n = clean(name, 40);
  if (!n || list.length >= maxDepartments || list.some((d) => same(d, n)))
    return list;
  return [...list, n];
}
// Departments to offer when Claude Code suggested none.
const fallbackDepartments: Record<UsingFor, string[]> = {
  business: ["Sales", "Operations", "Finance", "Customer service", "Marketing"],
  department: ["Team leads", "Specialists", "Admin"],
  work: ["My manager", "My team", "Clients"],
  project: ["Design", "Build", "Client"],
};
/** Departments to offer: the person's own, then suggestions, then "Me". */
export function departmentChoices(
  usingFor: UsingFor,
  chosen: string[],
  suggested: string[],
) {
  let list = [...chosen];
  for (const d of [
    ...(suggested.length ? suggested : fallbackDepartments[usingFor]),
    me,
  ])
    if (!list.some((x) => same(x, d))) list = [...list, d];
  return list;
}

/** Remove a department, and from every step it looked after. */
export function removeDepartment(
  list: string[],
  flow: FlowStep[],
  name: string,
) {
  return {
    departments: list.filter((d) => !same(d, name)),
    flow: flow.map((s) => ({
      ...s,
      owners: s.owners.filter((o) => !same(o, name)),
    })),
  };
}
/** Put a department on a step, or take it off if it's there. */
export function toggleOwner(flow: FlowStep[], id: string, department: string) {
  return flow.map((s) =>
    s.id !== id
      ? s
      : s.owners.some((o) => same(o, department))
        ? { ...s, owners: s.owners.filter((o) => !same(o, department)) }
        : { ...s, owners: [...s.owners, department] },
  );
}
export function placeOwner(flow: FlowStep[], id: string, department: string) {
  const step = flow.find((s) => s.id === id);
  if (!step || step.owners.some((o) => same(o, department))) return flow;
  return toggleOwner(flow, id, department);
}
export const ownedCount = (flow: FlowStep[]) =>
  flow.filter((s) => s.owners.length).length;

// Describing a step -------------------------------------------------------

/** Save a new description; the revision moves on only when it changed. */
export function describeStep(flow: FlowStep[], id: string, answer: string) {
  return flow.map((s) =>
    s.id === id && s.answer.trim() !== answer.trim()
      ? { ...s, answer: answer.slice(0, 2000), revision: s.revision + 1 }
      : s,
  );
}
/**
 * Send a message about a step. Everything the person has said becomes the
 * step's description, and the revision moves on so Claude Code replies.
 */
export function sendMessage(flow: FlowStep[], id: string, text: string) {
  const message = text.trim().slice(0, 2000);
  if (!message) return flow;
  return flow.map((s) => {
    if (s.id !== id) return s;
    const chat = [
      ...(s.chat ?? []),
      { id: `u${s.revision + 1}`, role: "user" as const, text: message },
    ].slice(-40);
    return {
      ...s,
      parked: s.parked === "skipped" ? s.parked : undefined,
      chat,
      answer: chat
        .filter((m) => m.role === "user")
        .map((m) => m.text)
        .join("\n")
        .slice(-2000),
      revision: s.revision + 1,
    };
  });
}

/**
 * Add Claude Code's replies to each step's conversation, once each. Returns
 * the same flow when nothing new has arrived.
 */
export function recordReplies(flow: FlowStep[], insights: Insights) {
  let changed = false;
  const next = flow.map((s) => {
    const insight = currentInsight(s, insights);
    const text = insight?.reply?.trim();
    const id = `a${s.revision}`;
    if (!text || s.revision === 0 || (s.chat ?? []).some((m) => m.id === id))
      return s;
    changed = true;
    return {
      ...s,
      chat: [...(s.chat ?? []), { id, role: "assistant" as const, text }].slice(-40),
    };
  });
  return changed ? next : flow;
}

/** Answer Claude Code's follow-up question (replacing an earlier answer). */
export function answerFollowUp(
  flow: FlowStep[],
  id: string,
  question: string,
  answer: string,
) {
  return flow.map((s) =>
    s.id !== id
      ? s
      : {
          ...s,
          followUps: [
            ...s.followUps.filter((f) => f.question !== question),
            { question, answer },
          ].slice(-6),
          revision: s.revision + 1,
        },
  );
}

/** The insight for this version of the step, if Claude Code has read it. */
export function currentInsight(step: FlowStep, insights: Insights) {
  const insight = insights[step.id];
  return insight && insight.revision === step.revision ? insight : undefined;
}
/** The latest insight even if a newer description is being read. */
export const latestInsight = (step: FlowStep, insights: Insights) =>
  insights[step.id];
/** True while Claude Code hasn't read the latest description yet. */
export const awaitingInsight = (step: FlowStep, insights: Insights) =>
  step.revision > 0 && !currentInsight(step, insights);

export const confidenceLabels = [
  "Just a name",
  "Rough idea",
  "Getting there",
  "Nearly there",
  "Clear",
];
/**
 * How well a step is understood, 0–4: Claude Code's judgement when it has
 * read the latest description, otherwise a guess from what's been given.
 */
export function confidence(step: FlowStep, insights: Insights) {
  const insight = currentInsight(step, insights);
  if (insight) return Math.max(0, Math.min(4, Math.round(insight.confidence)));
  const words = step.answer.trim().split(/\s+/).filter(Boolean).length;
  let guess = step.owners.length ? 1 : 0;
  if (words >= 8) guess = 2;
  if (words >= 40) guess = 3;
  const previous = latestInsight(step, insights)?.confidence ?? 0;
  return Math.max(guess, Math.min(4, Math.round(previous)));
}
/** How much of the flow is mapped, as a whole percentage. */
export function mappedPercent(flow: FlowStep[], insights: Insights) {
  if (!flow.length) return 0;
  const total = flow.reduce((sum, s) => sum + confidence(s, insights), 0);
  return Math.round((total / (flow.length * 4)) * 100);
}

/**
 * The question to ask about a step: Claude Code's own when it has written
 * one, otherwise a plain question from the step's place in the flow.
 */
export function askAbout(flow: FlowStep[], id: string, insights: Insights) {
  const step = flow.find((s) => s.id === id);
  const insight = step && latestInsight(step, insights);
  return insight?.question?.trim() || stepQuestion(flow, id);
}

/** The question that opens a step, in plain words. */
export function stepQuestion(flow: FlowStep[], id: string) {
  const at = flow.findIndex((s) => s.id === id);
  const step = flow[at];
  if (!step) return "";
  const title = lowerFirst(step.title);
  if (at > 0 && at === flow.length - 1)
    return `Once you’ve ${pastTense(flow[at - 1].title)}, what happens until you ${title}?`;
  if (at === 0)
    return `How do you ${title}? Walk us through it from the start.`;
  return `What happens when you ${title}? Walk us through it.`;
}
// "Sell bread" → "sold bread"-ish; falls back to "finished “Sell bread”".
const irregular: Record<string, string> = {
  buy: "bought",
  sell: "sold",
  make: "made",
  send: "sent",
  get: "got",
  do: "done",
  win: "won",
  build: "built",
  find: "found",
  take: "taken",
  pay: "paid",
  run: "run",
  hold: "held",
  write: "written",
  give: "given",
  meet: "met",
  bring: "brought",
};
function pastTense(title: string) {
  const [verb, ...rest] = lowerFirst(title).split(" ");
  const tail = rest.join(" ");
  const done =
    irregular[verb] ??
    (/e$/.test(verb)
      ? `${verb}d`
      : /[^aeiou]y$/.test(verb)
        ? verb.replace(/y$/, "ied")
        : /ing$|s$/.test(verb)
          ? ""
          : `${verb}ed`);
  if (!done) return `finished “${title.trim()}”`;
  return tail ? `${done} ${tail}` : done;
}

/** Park a step for later, skip it, or (undefined) bring it back. */
export function parkStep(flow: FlowStep[], id: string, parked?: Parked) {
  return flow.map((s) => (s.id === id ? { ...s, parked } : s));
}

/** How a step's square shows in the progress row. */
export type SquareState = "clear" | "started" | "todo" | "later" | "skipped";
export function squareState(step: FlowStep, insights: Insights): SquareState {
  if (step.parked === "skipped") return "skipped";
  const level = confidence(step, insights);
  if (level >= 4) return "clear";
  if (step.parked === "later") return "later";
  return level > 0 ? "started" : "todo";
}

/**
 * The step to ask about next: the least understood, earliest first. Skipped
 * steps are never offered; steps parked for later only once nothing else is
 * left. With `after`, the next open step after that one.
 */
export function nextStepToDescribe(
  flow: FlowStep[],
  insights: Insights,
  after?: string,
) {
  const at = flow.findIndex((s) => s.id === after);
  const order = after
    ? [...flow.slice(at + 1), ...flow.slice(0, at + 1)]
    : flow;
  const open = order.filter(
    (s) =>
      s.id !== after && s.parked !== "skipped" && confidence(s, insights) < 4,
  );
  const now = open.filter((s) => s.parked !== "later");
  const pick = now.length ? now : open;
  if (!pick.length) return undefined;
  const lowest = Math.min(...pick.map((s) => confidence(s, insights)));
  return after ? pick[0] : pick.find((s) => confidence(s, insights) === lowest);
}

/** Other things done regularly, to map as their own processes. */
export function addOtherProcess(list: OtherProcess[], title: string) {
  const t = clean(title, 80);
  if (!t || list.length >= 12 || list.some((p) => same(p.title, t)))
    return list;
  return [...list, { title: t, ticked: true }];
}
export function toggleOtherProcess(list: OtherProcess[], title: string) {
  return list.map((p) => (p.title === title ? { ...p, ticked: !p.ticked } : p));
}

/** The flow, departments and descriptions, for the Mapping brief. */
export function flowBrief(
  usingFor: UsingFor,
  flow: FlowStep[],
  departments: string[],
  others: OtherProcess[],
  insights: Insights,
) {
  if (!flow.length) return "";
  const kind = {
    business: "How the business makes money",
    department: "What the department does",
    work: "How the person’s work flows",
    project: "The project’s stages",
  }[usingFor];
  const lines = [
    `Workmap is for: ${usingFor === "work" ? "one person’s work" : `a ${usingFor}`}.`,
    `${kind}, in big steps: ${flow.map((s, i) => `${i + 1}. ${s.title}`).join("; ")}.`,
    departments.length &&
      `${usingFor === "work" ? "People" : "Departments"}: ${departments.join(", ")}.`,
    ...flow.map((s, i) => {
      const insight = latestInsight(s, insights);
      return [
        `Step ${i + 1}, ${s.title}`,
        s.owners.length && ` (looked after by ${s.owners.join(" and ")})`,
        s.note.trim() && `. Note: ${s.note.trim()}`,
        s.answer.trim() &&
          `. In their words: “${s.answer.trim().slice(0, 700)}”`,
        ...s.followUps.map((f) => `. ${f.question} ${f.answer}`),
        insight?.inside.length &&
          `. Steps inside: ${insight.inside
            .map((x) =>
              [
                x.title,
                x.who && `by ${x.who}`,
                x.tools?.length && `in ${x.tools.join(", ")}`,
              ]
                .filter(Boolean)
                .join(" "),
            )
            .join(" → ")}`,
        ".",
      ]
        .filter(Boolean)
        .join("");
    }),
    others.some((p) => p.ticked) &&
      `Other regular processes: ${others
        .filter((p) => p.ticked)
        .map((p) => p.title)
        .join(", ")}.`,
  ];
  return lines.filter(Boolean).join("\n");
}
