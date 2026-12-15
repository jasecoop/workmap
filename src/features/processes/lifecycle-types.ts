export type CanvasPosition = { x: number; y: number };
export type LifecycleState = {
  /** Short name on the map and in chat: A4, S2, D1, T1. Given on save. */
  code?: string;
  /** An end where the work stopped without the result (lost, declined). */
  stopped?: boolean;
  position?: CanvasPosition;
  value: string;
  label: string;
  initial: boolean;
  terminal: boolean;
};
export type ObjectMention = { object: string; label: string };
export type ProcessReference = {
  id: string;
  process: string;
  position?: CanvasPosition;
};
export type ProcessHandoff = {
  id: string;
  title: string;
  from: string;
  to: string;
  kind: "handoff" | "feedback" | "information";
  object: string | null;
  notes: string;
};
export type LifecycleTransition = {
  /** Short name on the map and in chat: A4, S2, D1, T1. Given on save. */
  code?: string;
  mentions?: ObjectMention[];
  handles?: {
    input?: [
      "left" | "right" | "top" | "bottom",
      "left" | "right" | "top" | "bottom",
    ];
    output?: [
      "left" | "right" | "top" | "bottom",
      "left" | "right" | "top" | "bottom",
    ];
  };
  position?: CanvasPosition;
  id: string;
  title: string;
  from: string | null;
  to: string | null;
  action: string | null;
  step: string | null;
  trigger: "manual" | "automatic" | "external";
  notes: string;
  // Tool record IDs this step uses (for example HubSpot, Gmail).
  tools?: string[];
  // How the step is done today, and what it could become. Without
  // `automation`, an automatic step is automated and anything else manual.
  automation?: "manual" | "assisted" | "automated" | null;
  automation_potential?: "manual" | "assisted" | "automated" | null;
  // Who does it: a human (a person's or area's ID in `by`) or AI (an agent
  // in `agent`, or a skill's ID or an AI app's name in `ai`). `approval` is
  // the older way of asking for a sign-off; a review step replaces it.
  by?: string | null;
  agent?: string | null;
  ai?: string | null;
  approval?: string | null;
  /** A review: the action it checks. The review comes straight after it on
   * the map, and Changes needed loops back to it. */
  after?: string;
  /** Makes the step a review: where it's asked, what to check, and what
   * each answer looks like there. */
  review?: StepReview;
  // Who answers for the step: a person's ID or a department's (group) ID.
  owner?: string | null;
  // Objects the step reads (object IDs). What it changes is the process's
  // object moving to the `to` state.
  inputs?: string[];
  // Other objects it makes or changes, and the state it leaves each in.
  outputs?: { object: string; state?: string | null }[];
  // How to do the step well: one short point per line.
  instructions?: string[];
  /** The answer that leads to this step when a decision sits before it
   * (Yes, No), or what sets off an optional step. Shown on its arrow. */
  when?: string;
  /** The path taken when no other answer applies. */
  default?: boolean;
  /** An extra that may or may not happen; its arrow is dashed. */
  optional?: boolean;
  /** The one file this step follows, as a path inside the folder. */
  file?: string | null;
  /** What happens here, in the describer's own words, while it's being
   * written. Saved as the step's own Markdown file
   * (instructions/<process>/<step>.md), never in the process file. */
  description?: string;
  /** A plain-English summary made from that file for people; `of` is the
   * fingerprint of the file it was made from. Never edited by hand. */
  summary?: StepSummary;
};
export type StepReview = {
  via?: "slack" | "email" | "tool" | "in-person";
  /** The channel, address or tool, e.g. #sales-approvals. */
  where?: string;
  /** What the reviewer checks: one short line each. */
  checks?: string[];
  /** What Approved looks like there, e.g. "React with ✅". */
  approved?: string;
  /** What Changes needed looks like, e.g. "Reply in the thread". */
  changes?: string;
};
/** Who asks: one person, area, object (e.g. a customer) or a typed name. */
export type StartAsker = {
  person?: string;
  group?: string;
  object?: string;
  name?: string;
};
export type StartEvent =
  | { kind: "parent" }
  | { kind: "manual"; who?: StartAsker[]; channels?: string[] }
  | {
      kind: "schedule";
      frequency: "daily" | "weekly" | "monthly";
      time: string;
      timezone: string;
      weekday: number;
      // Several weekdays ("every Monday and Thursday"); `weekday` is the first.
      weekdays?: number[];
      day: number;
    }
  | {
      kind: "object-change";
      object: string;
      property: string;
      value: string | null;
    }
  | {
      kind: "process";
      process: string;
      signal: "completed" | "handoff";
      handoff_object?: string | null;
    }
  | { kind: "external"; source: string; event: string };
export type ProcessStart = {
  /** Short name on the map and in chat: A4, S2, D1, T1. Given on save. */
  code?: string;
  id: string;
  // The name shown on the map; the trigger's description is used without one.
  label?: string;
  event: StartEvent;
  target: string | null;
  position?: CanvasPosition;
  handles?: [
    "left" | "right" | "top" | "bottom",
    "left" | "right" | "top" | "bottom",
  ];
};
export type ProcessContainer = {
  /** The highest code number ever given per letter, so none is reused. */
  last_codes?: Partial<Record<"T" | "S" | "A" | "D", number>>;
  starts?: ProcessStart[];
  references?: ProcessReference[];
  handoffs?: ProcessHandoff[];
  /** Forks: a question asked at a state, answered by the steps leaving it. */
  decisions?: ProcessDecision[];
  /** Sticky notes on this map. */
  stickies?: ProcessSticky[];
  position?: CanvasPosition;
  id: string;
  title: string;
  object: string | null;
  state_property: string | null;
  parent: string | null;
  notes: string;
  /** A sub-process's own area (department ID); else its process's. */
  group?: string | null;
  /** A sub-process's own owner (person ID); else its process's. */
  owner?: string | null;
  states: LifecycleState[];
  transitions: LifecycleTransition[];
  issues?: string[];
};
export type Lifecycle = {
  version: number;
  notes: string;
  containers: ProcessContainer[];
};
export const emptyLifecycle = (): Lifecycle => ({
  version: 1,
  notes: "",
  containers: [],
});

export type StepSummary = {
  text: string;
  points?: string[];
  of: string;
  by?: string;
  on?: string;
};

/** What Workmap read from a step's file when the map was built. */
/** Another step, as the step files link them. */
export type StepRef = { process: string; key: string; title: string };
export type BackgroundFile = {
  /** Earlier steps that make this file: an input handed over, not background. */
  from: StepRef[];
  written: string;
  path: string | null;
  exists: boolean;
  folder: boolean;
  why: string;
  scope: string;
};
export type StepFile = {
  /** The step's `file` as written: a path, optionally with `#Heading`. */
  file: string;
  path: string;
  /** The heading the step follows, when it follows one section. */
  section: string | null;
  text: string;
  lines: number;
  hash: string;
  summary: "fresh" | "stale" | "none";
  background: BackgroundFile[];
  /** What the step writes, and the later steps that read it. */
  outputs: StepOutput[];
  steps: string[];
};
export type StepOutput = {
  written: string;
  name: string;
  /** Inside this folder, or (project) inside the project the agent runs in. */
  path: string | null;
  project: boolean;
  format: string;
  artifact: string;
  usedBy: StepRef[];
};

/** A fork in a map: one question, asked when work reaches state `at`. The
 * steps leaving that state are its answers (each with `when`). */
/** A sticky note: free text placed anywhere on a map. Not part of the
 * process; nothing connects to it. */
export type ProcessSticky = {
  id: string;
  text: string;
  color?: "yellow" | "pink" | "blue" | "green";
  position?: CanvasPosition;
};
export type ProcessDecision = {
  /** Short name on the map and in chat: A4, S2, D1, T1. Given on save. */
  code?: string;
  id: string;
  /** The state where it's asked; null until a state is connected to it. */
  at: string | null;
  question: string;
  /** Its answers, in order (Yes, No). Each has a dot on the map to drag
   * onto the step it leads to; that step's `when` is the answer. */
  answers?: string[];
  /** Who answers: the agent works it out, or a person chooses. */
  decided_by?: "agent" | "person";
  /** The agent or person who answers. */
  who?: string | null;
  /** What the answer is worked out from, e.g. "The fact sheet". */
  from?: string;
  /** Where AI's instructions come from: rules written in the window (saved
   * as decisions/<process>/<name>.md), a file already in the folder, or an
   * agent or skill that already knows the work. */
  source?: "written" | "file" | "agent";
  /** A skill that answers, when the source is an agent or skill. */
  skill?: string | null;
  /** Anything extra the agent or skill should know for this question. */
  note?: string;
  /** When AI is less than `below` per cent sure, a person or area picks.
   * Absent: AI's answer always stands. */
  ask?: { below: number; who: string | null };
  /** The written rules, while they're being edited. Saved into the
   * decision's prompt file, never in the process file. */
  rules?: string[];
  /** Where the question comes from: a file (or `#Heading` section) in the
   * folder, shown with its summary like a step's instructions. */
  file?: string | null;
  summary?: StepSummary;
  position?: CanvasPosition;
};
