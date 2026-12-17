import { logoSlug, ToolLogo } from "@/lib/tool-logo";
import { ReferenceContext } from "../references/reference-context";
import { ReferenceInput } from "../references/ReferenceInput";
import { ReferenceText } from "../references/ReferenceText";
import { usedIn } from "./work-map-tree.mjs";
import { EntityPicker } from "../references/EntityPicker";
import { referenceText } from "../../lib/entity-references.mjs";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ReactFlow,
  ConnectionMode,
  Controls,
  Handle,
  Position,
  MarkerType,
  getNodesBounds,
  type NodeProps,
  type Node,
  type Edge,
  type NodeChange,
  type Connection,
  type ReactFlowInstance,
  type Viewport,
} from "@xyflow/react";
import {
  Play,
  Plus,
  X,
  ArrowRight,
  ChevronRight,
  Square,
  Zap,
  Workflow,
  Settings2,
  Trash2,
  UserCheck,
  Box,
  FileText,
  Diamond,
  GitFork,
  StickyNote,
  ListChecks,
  Check,
  GitMerge,
  RotateCcw,
  ShieldCheck,
  UserPlus,
  CornerDownRight,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ChooserWindow,
  ADDABLE_TYPES,
  ELEMENT_TYPES,
  ElementWindow,
  Segmented,
  WindowField,
  type ElementTone,
} from "./ElementWindow";
import {
  NeedsReviewField,
  ReviewFields,
  StepWhoFields,
  StepOwnerFields,
  WorkflowChooser,
} from "./ElementForms";
import {
  StatusChange,
  ToolPicker,
} from "./StepWindowParts";
import {
  DecisionWhoFields,
  DescribeField,
  ProcessStartWindow,
} from "./PromptWindows";
import { withPromptFiles } from "./prompt-files.mjs";
import { applyDraft, insertionFor, type StepDraft } from "./describe-step.mjs";
import { DescribeStepCard, NewStepBar, type DescribePhase } from "./DescribeStepCard";
import brain, {
  companyId,
  companyName,
  refreshCompanySnapshot,
  scopedKey,
  viewOnly,
} from "../../lib/brain";
import { EditorButton, openDefinitionEditor } from "../editor/DefinitionEditor";
import { VeroniGrid } from "../diagram/VeroniGrid";
import { SaveBar } from "../workspace/SaveBar";
import { veroniEdgeTypes, type DiagramEdge } from "../diagram/VeroniEdge";
import { snapPoint } from "../diagram/geometry.mjs";
import type { Process } from "./process-data";
import {
  emptyLifecycle,
  type Lifecycle,
  type ProcessContainer,
  type LifecycleState,
  type LifecycleTransition,
  type CanvasPosition,
  type ObjectMention,
  type ProcessReference,
  type ProcessHandoff,
  type ProcessStart,
  type ProcessDecision,
  type ProcessSticky,
} from "./lifecycle-types";
import "@xyflow/react/dist/style.css";
import "./lifecycle.css";
import { StartEditor } from "./StartEditor";
import { ChoiceSelect } from "@/components/choice-select";
import {
  StepStatusLine,
  stepStatus,
  type StepStatus,
} from "./StepStatus";
import { isCountedStep } from "./automation.mjs";
import { startLabel, newStartEvent } from "./process-starts";
import { EntityName, EntityNameInput } from "./EntityName";
import { toolTint } from "../onboarding/onboarding-tools";
import {
  mapParams,
  processHref,
  processTrail,
  referenceWouldCycle,
  showInside,
} from "./process-navigation";
import { useCardMotion } from "../diagram/use-card-motion";
import {
  magicNodes,
  processCompletion,
  processDepth,
  processNodeChange,
  useCanvasMagic,
} from "../magic/canvas-magic";
import { leaveMap } from "../magic/motion";
import {
  doerName,
  StepCardRows,
  stepCardInfo,
  type CardEdit,
  type StepCardInfo,
} from "./StepCard";
import { CardMenu, type CardMenuOpen } from "./CardMenu";
import { ActionWindow } from "./ActionWindow";
import { assignCodes, codesOf } from "./node-codes.mjs";
import {
  CodeTag,
  LinkTarget,
  NodeRow,
  ObjectChip,
  type NodeIconKind,
} from "./NodeParts";
import { StepChecklist, type ChecklistItem } from "./StepChecklist";
import { useCardDisplay, type CardDisplay } from "./card-display";
import { DisplayMenu } from "./DisplayMenu";
import {
  addReview,
  isReview,
  removeReview,
  reviewOf,
  whoOf,
  type Who,
} from "./step-model.mjs";
import {
  graphLayout,
  miniature,
  transitionPorts,
  automaticPorts,
  parentCamera,
  type PortSide,
} from "./process-map-geometry";

type ElementKind =
  | "start"
  | "state"
  | "action"
  | "automation"
  | "subprocess"
  | "reference"
  | "decision"
  | "sticky";
type GraphData = {
  kind: ElementKind;
  group?: { name: string; color: string };
  /** How many places use this Workmap (reference cards only). */
  usedIn?: number;
  /** A sub-process with no area: "+ Area" on its card picks one. */
  pickArea?: (id: string) => void;
  title: string;
  subtitle: string;
  open: () => void;
  placement?: () => void;
  enter?: () => void;
  terminal?: boolean;
  preview?: ReturnType<typeof miniature>;
  mentions?: ObjectMention[];
  object?: string | null;
  // Tools a step uses, shown on its card.
  tools?: { id: string; title: string }[];
  // How a step is done, by whom, and who approves it.
  status?: StepStatus;
  // The file the step follows, or "missing" when nothing says how to do it.
  stepFile?:
    | {
        name: string;
        path: string;
        background: number;
        stale: boolean;
      }
    | "missing";
  // A step's rows (IN, OUT, TOOLS, BY, OWNER, approval) and which to show.
  step?: StepCardInfo;
  display?: CardDisplay;
  // Faded back by the map's automation filter.
  faded?: boolean;
  // A decision's answers, each with a dot to drag onto where it leads.
  answers?: string[];
  // A sticky note: its text and colour, and whether it's being written.
  sticky?: {
    text: string;
    color: StickyColor;
    editing: boolean;
    onText: (text: string) => void;
    onColor: (color: StickyColor) => void;
    onRemove: () => void;
  };
  // Who does a step (its colour), whether it's a review, and what's left
  // before it's finished.
  who?: Who | null;
  review?: boolean;
  finish?: ChecklistItem[];
  // Finished, and the map shows checklists: the card says Ready.
  ready?: boolean;
  // Its code (A4, S2, D1, T1), the icon inside the code, and the words
  // after it ("Action · Manual", "End · Done").
  code?: string;
  iconKind?: NodeIconKind;
  kindLabel?: string;
  // A state is a pill on the line unless it has more to say.
  stateKind?: "pill" | "start-state" | "end" | "stopped" | "meet";
  meetFrom?: string[];
  // Who can start a trigger.
  askers?: string[];
  // Rows that lead somewhere, each with its own port: an action's Review,
  // a review's Approved and Changes needed.
  links?: {
    review?: { code?: string; name?: string };
    approved?: { code?: string; name?: string };
    changes?: { code?: string; name?: string };
  };
  // Opens a chip's menu on the card (steps only).
  edit?: CardEdit;
  // Where each of a decision's answers leads.
  answerTargets?: Record<string, { code?: string; name?: string }>;
  // The card for describing a new step, and the bar under new steps.
  describe?: Parameters<typeof DescribeStepCard>[0];
  bar?: Parameters<typeof NewStepBar>[0];
};
/** A decision's answers (Yes, No): rename, reorder by default, remove or
 * add them. Each is joined to a step by dragging its dot on the map. */
function DecisionAnswers({
  labels,
  steps,
  onChange,
}: {
  labels: string[];
  steps: LifecycleTransition[];
  onChange: (labels: string[], steps: LifecycleTransition[]) => void;
}) {
  const stepFor = (label: string) => steps.find((t) => t.when?.trim() === label.trim());
  const rename = (i: number, next: string) => {
    const before = labels[i];
    onChange(
      labels.map((l, j) => (j === i ? next : l)),
      steps.map((t) => (before.trim() && t.when?.trim() === before.trim() ? { ...t, when: next } : t)),
    );
  };
  const remove = (i: number) => {
    const before = labels[i];
    onChange(
      labels.filter((_, j) => j !== i),
      steps.map((t) =>
        t.when?.trim() === before.trim() ? { ...t, when: undefined, default: undefined } : t,
      ),
    );
  };
  return (
    <section className="step-section decision-answers">
      <h3 className="focus-label">Answers</h3>
      <ul>
        {labels.map((label, i) => {
          const step = stepFor(label);
          return (
            <li key={i}>
              <input
                aria-label={`Answer ${i + 1}`}
                placeholder="Yes"
                value={label}
                onChange={(e) => rename(i, e.target.value)}
              />
              <ArrowRight aria-hidden="true" />
              {step ? (
                <span title={referenceText(step.title)}>{referenceText(step.title)}</span>
              ) : (
                <span className="decision-answer-open">Not connected · drag its dot on the map</span>
              )}
              <button
                type="button"
                className="decision-answer-remove"
                aria-label={`Remove ${label || "this answer"}`}
                onClick={() => remove(i)}
              >
                <X aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="decision-answers-foot">
        <button
          type="button"
          className="step-instruction-add"
          onClick={() => onChange([...labels, ""], steps)}
        >
          <Plus aria-hidden="true" />
          Add an answer
        </button>
        <small>Drag an answer's dot on the map to change where it goes</small>
      </div>
    </section>
  );
}
/** A decision's answers: its own list, or the answers its paths already use. */
function answersOf(d: ProcessDecision, transitions: LifecycleTransition[]) {
  if (d.answers?.length) return d.answers;
  return [
    ...new Set(
      transitions
        .filter((t) => d.at != null && t.from === d.at && !t.optional && t.when)
        .map((t) => t.when!.trim()),
    ),
  ];
}
/** Who answers a decision, in a line: "Claude Code works it out, from the fact sheet". */
function decider(d: ProcessDecision) {
  const name =
    d.decided_by === "person"
      ? brain.people.find((p) => p.id === d.who)?.title
      : brain.agents.find((a) => a.id === d.who)?.title;
  const who =
    d.decided_by === "person"
      ? `${name ?? "A person"} chooses`
      : d.decided_by === "agent"
        ? `${name ?? "The agent"} works it out`
        : "";
  const from = d.from?.trim() ? `from ${d.from.trim()}` : "";
  return [who, from].filter(Boolean).join(", ");
}
/** The files a step hands on, as a short label for the arrow leaving it. */
function handover(processId: string, containerId: string, id: string) {
  const outputs = brain.stepFiles?.[processId]?.[`${containerId}/${id}`]?.outputs ?? [];
  const names = outputs.map((o) =>
    o.name.endsWith("/") && o.artifact ? o.artifact : o.name,
  );
  if (!names.length) return "";
  return names.length > 2
    ? `${names.slice(0, 2).join(", ")} +${names.length - 2}`
    : names.join(", ");
}
/** What a step card says about the file the step follows. */
function cardFile(
  processId: string,
  containerId: string,
  t: LifecycleTransition,
): GraphData["stepFile"] {
  // A review's instructions are its own fields (where, checks, answers).
  if (!t.file)
    return t.instructions?.length || t.step || t.review ? undefined : "missing";
  const info = brain.stepFiles?.[processId]?.[`${containerId}/${t.id}`];
  const [path, section] = t.file.split(/#(.*)/s);
  const parts = path.split("/");
  // The file's own name, with its folder when the name alone (CONTEXT.md,
  // SKILL.md) says little.
  const name =
    !section?.trim() &&
    parts.length > 1 &&
    /^(context|skill|readme|index)\.md$/i.test(parts.at(-1)!)
      ? parts.slice(-2).join("/")
      : parts.at(-1)!;
  return {
    name: section?.trim() ? `${name} § ${section.trim()}` : name,
    path: t.file,
    background: info
      ? (info.background?.length ?? 0) + (info.outputs?.length ?? 0)
      : 0,
    stale: info?.summary === "stale",
  };
}
type GraphNode = Node<GraphData, "element" | "decision" | "sticky" | "describe" | "newbar">;
type Selection =
  | { kind: "start"; original?: string; value: ProcessStart }
  | { kind: "state"; original?: string; value: LifecycleState }
  | {
      kind: "transition";
      original?: string;
      value: LifecycleTransition;
      /** Set when "Needs review" is changed in the window: who reviews (a
       * person's or area's ID, "" for not chosen yet), or null for off. */
      reviewer?: string | null;
    }
  | { kind: "container"; original?: string; value: ProcessContainer }
  | { kind: "reference"; original?: string; value: ProcessReference }
  | { kind: "handoff"; original?: string; value: ProcessHandoff }
  | {
      kind: "decision";
      original?: string;
      value: ProcessDecision;
      // The steps leaving its state that answer it, edited here.
      answers: LifecycleTransition[];
    };
const icons = {
  start: Play,
  state: Square,
  action: ArrowRight,
  automation: Zap,
  subprocess: Workflow,
  reference: Workflow,
  decision: GitFork,
  sticky: StickyNote,
};
const labels = {
  start: "Trigger",
  state: "State",
  action: "Action",
  automation: "Automation",
  subprocess: "Process",
  reference: "Existing process",
  decision: "Decision",
  sticky: "Sticky note",
};
// Title, help line and tile for the centred window.
function windowInfo(
  selection: Selection,
  rootId: string,
): {
  tone: ElementTone;
  icon: (typeof ELEMENT_TYPES)[number]["icon"];
  title: string;
  help: string;
} {
  const type = (kind: (typeof ELEMENT_TYPES)[number]["kind"]) =>
    ELEMENT_TYPES.find((t) => t.kind === kind)!;
  const isNew = !selection.original;
  const pick = (
    kind: (typeof ELEMENT_TYPES)[number]["kind"],
    noun: string,
    help?: string,
  ) => {
    const t = type(kind);
    return {
      tone: t.tone,
      icon: t.icon,
      title: isNew
        ? `Add ${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`
        : `Edit ${noun}`,
      help: help ?? t.help,
    };
  };
  switch (selection.kind) {
    case "start":
      return pick("start", "trigger");
    case "state":
      return pick("state", "state");
    case "transition":
      return pick("action", selection.value.review ? "review" : "action");
    case "reference":
      return isNew
        ? {
            ...pick("reference", "existing workflow"),
            title: "Add an existing workflow",
          }
        : { ...pick("reference", "workflow"), title: "Workflow on this map" };
    case "handoff":
      return {
        ...pick(
          "reference",
          "handoff",
          "How work passes between two workflows",
        ),
        tone: "workflow",
      };
    case "decision":
      return {
        tone: "decision",
        icon: Diamond,
        title: isNew ? "Add a decision" : "Decision",
        help: "One question, asked here. Each step leaving this state is an answer.",
      };
    case "container":
      return selection.original === rootId
        ? {
            tone: "settings",
            icon: Settings2,
            title: "Process settings",
            help: "The record this process follows, and notes",
          }
        : pick("subprocess", "subprocess");
  }
}
const uid = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const startId = (id: string) => `start:${id}`;
const resolveName = (id: string) =>
  brain.objects.find((o) => o.id === id)?.name ??
  brain.processes.find((p) => p.id === id)?.title ??
  id;
const sid = (value: string) => `state:${value}`;
const tid = (id: string) => `transition:${id}`;
const cid = (id: string) => `container:${id}`;
const did = (id: string) => `decision:${id}`;
const kid = (id: string) => `sticky:${id}`;
const rid = (id: string) => `reference:${id}`;
const clean = (model: Lifecycle): Lifecycle => ({
  ...model,
  containers: model.containers.map((c) => {
    const next = { ...c };
    delete next.issues;
    return next;
  }),
});
const blankContainer = (
  title: string,
  parent: string | null = null,
): ProcessContainer => ({
  id: uid("process"),
  title,
  parent,
  object: null,
  state_property: null,
  notes: "",
  states: [],
  transitions: [],
});
const storedModel = (process: Process) => {
  const model = clean(process.lifecycle ?? emptyLifecycle());
  if (!model.containers.length)
    model.containers.push(blankContainer(process.title));
  return model;
};
// How a step's tool reads.
const toolTitle = (id: string) =>
  brain.tools.find((t) => t.id === id)?.title ?? id;
// A small tinted letter mark, stable for the same tool name.
function ToolMark({ title }: { title: string }) {
  const tint = toolTint(title);
  return (
    <span
      className="process-step-tool-mark"
      aria-hidden="true"
      style={{ background: tint.background, color: tint.color }}
    >
      <ToolLogo
        slug={logoSlug(title)}
        fallback={title.trim().charAt(0).toUpperCase()}
        size={12}
      />
    </span>
  );
}
// Card widths (Paper ⑧): room for In → Out side by side.
const CARD_WIDTH = { action: 320, start: 320, decision: 320, state: 260 };
const START_KINDS: Record<ProcessStart["event"]["kind"], string> = {
  manual: "Someone asks",
  schedule: "Schedule",
  "object-change": "Object changes",
  process: "Workmap ends",
  external: "Outside event",
  parent: "Started by parent",
};
/** Who can start it, by name: a person, area, object or a typed name. */
function askerName(a: { person?: string; group?: string; object?: string; name?: string }) {
  if (a.person) return brain.people.find((p) => p.id === a.person)?.title ?? a.person;
  if (a.group) return brain.groups.find((g) => g.id === a.group)?.name ?? a.group;
  if (a.object) return resolveName(a.object);
  return a.name?.trim() ?? "";
}
/** A state is a pill on the line unless it's where the object starts or
 * ends, or where two or more lines meet. */
function stateLook(
  s: LifecycleState,
  c: ProcessContainer,
  codes: Map<string, string>,
): Pick<GraphData, "stateKind" | "iconKind" | "kindLabel" | "meetFrom"> {
  const into = c.transitions.filter((t) => t.to === s.value);
  if (s.terminal)
    return s.stopped
      ? { stateKind: "stopped", iconKind: "stopped", kindLabel: "End · Stopped" }
      : { stateKind: "end", iconKind: "end", kindLabel: "End · Done" };
  if (s.initial)
    return { stateKind: "start-state", iconKind: "start-state", kindLabel: "State · Start" };
  if (into.length > 1)
    return {
      stateKind: "meet",
      iconKind: "meet",
      kindLabel: "State · Paths meet",
      meetFrom: into.map((t) => codes.get(tid(t.id)) ?? "").filter(Boolean),
    };
  return { stateKind: "pill", iconKind: "state", kindLabel: "State" };
}
function ElementNode({ data, selected }: NodeProps<GraphNode>) {
  const Icon = icons[data.kind];
  // A plain state: a pill on the line, centred in its slot so the lines
  // in and out stay straight.
  if (data.kind === "state" && data.stateKind === "pill")
    return (
      <div className={`process-map-element element-state state-pill ${selected ? "is-selected" : ""}`}>
        {/* The connectors sit on the pill itself, not on its taller slot. */}
        <span className="node-pill">
          {[Position.Top, Position.Right, Position.Bottom, Position.Left].map((side) => (
            <Handle key={side} type="source" position={side} id={side} />
          ))}
          <CodeTag code={data.code} kind="state" />
          {data.object && <strong>{resolveName(data.object)}</strong>}
          <span>{data.object ? "· " : ""}{referenceText(data.title)}</span>
        </span>
      </div>
    );
  return (
    <div
      className={`process-map-element element-${data.kind} ${data.review ? "is-review" : data.who ? `who-${data.who}` : ""} ${data.finish ? "to-finish" : ""} ${selected ? "is-selected" : ""} ${data.tools?.length ? "has-tools" : ""} ${data.faded ? "is-faded" : ""} ${data.status?.approval ? "has-approval" : ""}`}
      style={
        data.group
          ? ({ "--process-group-color": data.group.color } as CSSProperties)
          : undefined
      }
      data-group-assigned={data.group ? "true" : undefined}
      data-state-kind={data.stateKind}
      data-used-in={data.usedIn && data.usedIn > 1 ? "true" : undefined}
    >
      {[Position.Top, Position.Right, Position.Bottom, Position.Left].map(
        (side) => (
          <Handle
            key={side}
            type="source"
            position={side}
            id={side}
            isConnectableEnd={data.kind !== "start"}
            isConnectableStart={!data.terminal}
          />
        ),
      )}
      <div className="diagram-card-surface process-card-surface">
        {data.kind === "reference" || data.kind === "subprocess" ? (
          // Icon and title on the left, the area tag top right.
          <div className="process-card-heading">
            <div className="process-map-title process-card-title nodrag nopan">
              <Icon size={15} aria-hidden="true" className="process-card-icon" />
              <EntityName
                title={data.title}
                mentions={data.mentions}
                onEdit={data.enter ?? data.open}
              />
            </div>
            {data.group ? (
              <span className="process-department-tag">{data.group.name}</span>
            ) : data.pickArea ? (
              // Clicks in its menu stay in the menu, not on the card.
              <span
                className="process-area-picker nodrag nopan"
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                <EntityPicker
                  kind="department"
                  onPick={data.pickArea}
                  newLabel="New area"
                  onNew={() => (window.location.hash = "/business-map/departments")}
                  trigger={(open) => (
                    <button
                      type="button"
                      className="process-department-tag process-area-add"
                      onClick={open}
                    >
                      <Plus aria-hidden="true" />
                      Area
                    </button>
                  )}
                />
              </span>
            ) : null}
          </div>
        ) : (
          <span className="process-map-kind node-head">
            {data.edit ? (
              <button
                type="button"
                className="node-code-button nodrag nopan"
                aria-label={`${data.code ?? "Code"}: copy, change who does it, or open`}
                onClick={(e) => {
                  e.stopPropagation();
                  data.edit!("code", e.currentTarget);
                }}
              >
                <CodeTag code={data.code} kind={data.iconKind ?? "action"} />
              </button>
            ) : (
              <CodeTag code={data.code} kind={data.iconKind ?? "action"} />
            )}
            <span className="node-kind-label">{data.kindLabel ?? labels[data.kind]}</span>
            {data.finish && (
              <span className="step-to-finish-tag">
                To finish · {data.finish.filter((p) => p.done).length} of{" "}
                {data.finish.length}
              </span>
            )}
            {data.ready && (
              <span className="step-to-finish-tag step-ready-tag">
                <Check aria-hidden="true" />
                Ready
              </span>
            )}
          </span>
        )}
        {data.kind !== "reference" && data.kind !== "subprocess" && (
          <div className="process-map-title nodrag nopan">
            {data.kind === "state" && data.object && (
              <ObjectChip id={data.object} name={resolveName(data.object)} />
            )}
            <EntityName title={data.title} mentions={data.mentions} onEdit={data.open} />
          </div>
        )}
        {/* Always shown, at every zoom, so a subprocess reads as one. */}
        {data.preview && (
          <svg
            className="subprocess-preview"
            viewBox="0 0 288 100"
            role="img"
            aria-label={`Preview of ${data.title}: ${data.subtitle}`}
          >
            {data.preview.edges.map((edge, i) => {
              const a = data.preview!.nodes.find((n) => n.id === edge.source),
                b = data.preview!.nodes.find((n) => n.id === edge.target);
              return a && b ? (
                <path
                  key={i}
                  d={`M ${a.x} ${a.y} H ${(a.x + b.x) / 2} V ${b.y} H ${b.x}`}
                  fill="none"
                  stroke="#776a87"
                  strokeWidth="1"
                />
              ) : null;
            })}
            {data.preview.nodes.map((node) => (
              <rect
                key={node.id}
                className={`mini-${node.kind}`}
                x={node.x - 5}
                y={node.y - 5}
                width={node.kind === "subprocess" ? 14 : 10}
                height="10"
                rx="2"
              />
            ))}
            {!data.preview.nodes.length && (
              <text x="144" y="54" textAnchor="middle">
                Empty process · open it to build
              </text>
            )}
          </svg>
        )}
        {data.finish ? (
          <ul className="step-finish-list" aria-label="To finish">
            {data.finish.map((part) => (
              <li
                key={part.key}
                data-done={part.done || undefined}
                data-next={
                  part === data.finish!.find((p) => !p.done) || undefined
                }
              >
                {part.done ? <Check aria-hidden="true" /> : <i aria-hidden="true" />}
                <span>
                  {part.label}
                  {part.done && part.detail && ` · ${part.detail}`}
                </span>
              </li>
            ))}
          </ul>
        ) : data.step && data.display ? (
          <StepCardRows info={data.step} display={data.display} edit={data.edit} />
        ) : (
          <>
        {!!data.tools?.length && (
          <ul className="process-step-tools" aria-label="Tools used">
            {data.tools.map((tool) => (
              <li key={tool.id} title={tool.title}>
                <ToolMark title={tool.title} />
                <span>{tool.title}</span>
              </li>
            ))}
          </ul>
        )}
        {data.status?.approval && (
          <span className="step-approval">
            <UserCheck aria-hidden="true" />
            Needs approval · {data.status.approval}
          </span>
        )}
          </>
        )}
        {data.meetFrom && data.meetFrom.length > 1 && (
          <div className="node-rows">
            <NodeRow icon={GitMerge} label="From">
              {data.meetFrom.map((code) => (
                <code key={code} className="node-link-code">{code}</code>
              ))}
            </NodeRow>
          </div>
        )}
        {data.kind === "start" && !!data.askers?.length && (
          <div className="node-rows">
            <NodeRow icon={UserPlus} label="Asked by">
              {data.askers.map((name) => (
                <span key={name} className="node-chip">{name}</span>
              ))}
            </NodeRow>
          </div>
        )}
        {data.links && (
          <div className="node-rows node-links">
            {data.links.review && (
              <NodeRow icon={ShieldCheck} label="Review" link="review">
                <LinkTarget {...data.links.review} />
              </NodeRow>
            )}
            {data.links.approved && (
              <NodeRow icon={Check} label="Approved" link="approved" tone="approved">
                <LinkTarget {...data.links.approved} />
              </NodeRow>
            )}
            {data.links.changes && (
              <NodeRow icon={RotateCcw} label="Changes" link="changes" tone="changes">
                <LinkTarget {...data.links.changes} />
              </NodeRow>
            )}
          </div>
        )}
        {!data.finish && (!data.display || data.display.file) && (
          <>
        {data.stepFile === "missing" ? (
          <span className="process-step-file" data-missing="true">
            <Plus aria-hidden="true" />
            No instructions file
          </span>
        ) : (
          data.stepFile && (
            <span
              className="process-step-file"
              data-stale={data.stepFile.stale || undefined}
              title={
                data.stepFile.stale
                  ? `${data.stepFile.path} changed after its summary was made`
                  : data.stepFile.path
              }
            >
              <FileText aria-hidden="true" />
              <span>{data.stepFile.name}</span>
              {data.stepFile.background > 0 && (
                <small>+{data.stepFile.background}</small>
              )}
            </span>
          )
        )}
          </>
        )}
        {(data.kind === "reference" || data.kind === "subprocess") && (
        <div className="process-card-footer">
          {data.step ? (
            !data.step.level && <small>{data.subtitle}</small>
          ) : data.status ? (
            <StepStatusLine status={data.status} />
          ) : (
            <small>{data.subtitle}</small>
          )}
          {data.enter && (
            <button
              className="process-map-enter nodrag nopan"
              onClick={(event) => {
                event.stopPropagation();
                data.enter?.();
              }}
            >
              Open <ArrowRight size={13} />
            </button>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
/** A fork: a black state with a small diamond, asking one question. Its
 * answers leave on the right, labelled on their arrows. */
function DecisionNode({ data, selected }: NodeProps<GraphNode>) {
  return (
    <div className={`process-decision ${selected ? "is-selected" : ""}`}>
      {/* A state connects in on the left: where the question is asked. */}
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        isConnectableStart={false}
      />
      {[Position.Top, Position.Right, Position.Bottom].map((side) => (
        <Handle
          key={side}
          type="source"
          position={side}
          id={side}
          isConnectable={false}
          className="process-decision-hidden-port"
        />
      ))}
      <span className="process-map-kind node-head">
        <CodeTag code={data.code} kind="decision" />
        <span className="node-kind-label">Decision</span>
      </span>
      <span className="process-decision-title">{referenceText(data.title)}</span>
      {data.subtitle && <small>{data.subtitle}</small>}
      {!!data.answers?.length && (
        <div className="node-rows node-links process-decision-answers">
          {data.answers.map((answer) => (
            // Drag from the dot onto the step (or state) it leads to.
            <NodeRow
              key={answer}
              icon={CornerDownRight}
              label={answer}
              link={`answer:${answer}`}
            >
              <LinkTarget {...data.answerTargets?.[answer]} />
            </NodeRow>
          ))}
        </div>
      )}
    </div>
  );
}
type StickyColor = NonNullable<ProcessSticky["color"]>;
const STICKY_COLORS: StickyColor[] = ["yellow", "pink", "blue", "green"];
/** A sticky note: free text anywhere on the map. Click to write; drag it
 * by its edge; pick a colour or remove it from the strip along its foot. */
function StickyNode({ data }: NodeProps<GraphNode>) {
  const note = data.sticky!;
  return (
    <div
      className={`process-sticky ${note.editing ? "is-editing" : ""}`}
      data-color={note.color}
    >
      {note.editing ? (
        <textarea
          className="process-sticky-text nodrag nowheel"
          aria-label="Sticky note"
          placeholder="Write a note…"
          defaultValue={note.text}
          autoFocus
          maxLength={2000}
          onBlur={(e) => note.onText(e.currentTarget.value)}
          onKeyDown={(e) => {
            // Keys type into the note, not the map.
            e.stopPropagation();
            if (e.key === "Escape") e.currentTarget.blur();
          }}
        />
      ) : (
        <p className="process-sticky-text">
          {note.text || (
            <span className="process-sticky-empty">Click to write</span>
          )}
        </p>
      )}
      <div className="process-sticky-tools nodrag">
        {STICKY_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            className="process-sticky-swatch"
            data-color={color}
            aria-label={`Make it ${color}`}
            aria-pressed={note.color === color}
            // Keep the text box focused while choosing a colour.
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              note.onColor(color);
            }}
          />
        ))}
        <button
          type="button"
          className="process-sticky-remove"
          aria-label="Remove note"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            note.onRemove();
          }}
        >
          <X />
        </button>
      </div>
    </div>
  );
}
const nodeTypes = {
  element: ElementNode,
  decision: DecisionNode,
  sticky: StickyNode,
  describe: ({ data }: NodeProps<GraphNode>) =>
    data.describe ? <DescribeStepCard {...data.describe} /> : null,
  newbar: ({ data }: NodeProps<GraphNode>) => (data.bar ? <NewStepBar {...data.bar} /> : null),
};
const fitOptions = { padding: 0.2, maxZoom: 1 };

export function ProcessLifecycle({
  process,
  onOpenStep,
  onFocusChange,
  create = false,
  embedded,
  chrome,
  peek = 0,
}: {
  process: Process;
  onOpenStep: (id: string) => void;
  /** Called with the subprocess the map is showing, or null at the top. */
  onFocusChange?: (
    inner: { id: string; title: string; notes: string } | null,
  ) => void;
  create?: boolean;
  /** Shown inside another page (the new-process wizard): that page saves,
   * so the map keeps no draft of its own and hears about every change. */
  embedded?: { onChange: (model: Lifecycle) => void };
  /** What floats on the map besides its own controls: beside the path
   * (leading), top centre, top right after Display (actions), and the
   * bottom-right corner. */
  chrome?: {
    leading?: ReactNode;
    center?: ReactNode;
    actions?: ReactNode;
    corner?: ReactNode;
  };
  /** Only the top this many pixels of the map are in view (Details is open
   * over the rest): centre the map in that strip, and put it back after. */
  peek?: number;
}) {
  const key = scopedKey(`workmap.lifecycle-draft.${process.id}`);
  const [canonical] = useState(() => storedModel(process));
  const [draft, setDraft] = useState<{ model: Lifecycle; revision: string }>(
    () => {
      if (embedded) return { model: canonical, revision: brain.revision };
      try {
        const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
        if (
          saved?.model?.version === 1 &&
          Array.isArray(saved.model.containers) &&
          saved.model.containers.length &&
          typeof saved.revision === "string"
        )
          return saved;
      } catch {
        /* Use the source definition if draft storage is unavailable. */
      }
      return { model: canonical, revision: brain.revision };
    },
  );
  // A link can open the map inside a sub-process (?in=) and on a step (?step=).
  const [focus, setFocus] = useState(() => {
    const { inside } = mapParams();
    return inside && draft.model.containers.some((item) => item.id === inside)
      ? inside
      : "";
  });
  // What step cards show: each person's own choice.
  const [display, setDisplay] = useCardDisplay();
  const [chooser, setChooser] = useState(false);
  // Adding a step by describing it (Paper "add step with AI" ⑦): choosing
  // the spot, the card being written, and new steps until they're kept.
  const [placing, setPlacing] = useState(false);
  const [describe, setDescribe] = useState<{
    position: CanvasPosition;
    edge: string | null;
    text: string;
    phase: DescribePhase;
    error?: string;
  } | null>(null);
  const [fresh, setFresh] = useState<{
    ids: string[];
    states: string[];
    before: Lifecycle;
    position: CanvasPosition;
    edge: string | null;
    text: string;
  } | null>(null);
  const [ai, setAi] = useState<string | null | undefined>(undefined);
  const asking = useRef<AbortController | null>(null);
  useEffect(() => {
    if (embedded) return;
    let live = true;
    fetch(`/api/describe-step?company=${encodeURIComponent(companyId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { ai: null }))
      .then((r: { ai: string | null }) => live && setAi(r.ai ?? null))
      .catch(() => live && setAi(null));
    return () => {
      live = false;
    };
  }, [embedded]);
  // Where a new process goes while its owner chooses how to make it.
  const [processChoice, setProcessChoice] = useState<CanvasPosition | null>(
    null,
  );
  const [selection, setSelection] = useState<Selection | null>(() => {
    const { inside, step } = mapParams();
    const shown =
      draft.model.containers.find((item) => item.id === inside) ??
      draft.model.containers.find((item) => !item.parent);
    const t = shown?.transitions.find((item) => item.id === step);
    return t ? { kind: "transition", original: t.id, value: { ...t } } : null;
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [baseline, setBaseline] = useState(canonical);
  const [history, setHistory] = useState<Lifecycle[]>([]);
  const [measurements, setMeasurements] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const flow = useRef<ReactFlowInstance<GraphNode, Edge> | null>(null);
  const motion = useCardMotion();
  const [cameras, setCameras] = useState<Record<string, Viewport>>({});
  const stage = useRef<HTMLDivElement>(null);
  // The view before Details slid up, to return to when it slides down.
  const beforePeek = useRef<Viewport | null>(null);
  const peekRef = useRef(peek);
  peekRef.current = peek;
  function centreInPeek(duration: number) {
    const instance = flow.current;
    const box = stage.current;
    const shown = instance?.getNodes() ?? [];
    if (!instance || !box || !shown.length) return;
    beforePeek.current ??= instance.getViewport();
    const bounds = getNodesBounds(shown);
    // The strip under the floating controls (52px) and above the sheet.
    const top = 52;
    const middle = (top + peekRef.current) / 2;
    const zoom = Math.min(
      beforePeek.current.zoom,
      (box.clientWidth - 96) / Math.max(bounds.width, 1),
    );
    void instance.setViewport(
      {
        x: box.clientWidth / 2 - (bounds.x + bounds.width / 2) * zoom,
        y: middle - (bounds.y + bounds.height / 2) * zoom,
        zoom,
      },
      { duration },
    );
  }
  useEffect(() => {
    if (peek) centreInPeek(360);
    else if (flow.current) {
      if (beforePeek.current)
        void flow.current.setViewport(beforePeek.current, { duration: 360 });
      // Opened straight onto Details: there was no earlier view to return to.
      else void flow.current.fitView({ ...fitOptions, duration: 360 });
      beforePeek.current = null;
    }
    // Only when Details opens or closes.
  }, [peek]);
  const dragStart = useRef<Lifecycle | null>(null);
  // Where cards were dragged to during the current drag.
  const dragMoves = useRef(new Map<string, { x: number; y: number }>());
  const model = draft.model;
  const trail = processTrail();
  const placesUsed = usedIn(process.id, brain.processes);
  const openReferenced = (id: string) =>
    leaveMap(() =>
      window.location.assign(processHref(id, [...trail, process.id])),
    );
  const c =
    model.containers.find((item) => item.id === focus) ??
    model.containers.find((item) => !item.parent) ??
    model.containers[0];
  const children = model.containers.filter((item) => item.parent === c.id);
  // The page header follows the map into a subprocess.
  const innerTitle = c.parent ? c.title : null;
  const innerNotes = c.parent ? c.notes : "";
  const innerId = c.parent ? c.id : null;
  useEffect(() => {
    onFocusChange?.(
      innerTitle === null || innerId === null
        ? null
        : { id: innerId, title: innerTitle, notes: innerNotes },
    );
  }, [innerId, innerTitle, innerNotes, onFocusChange]);
  const dirty = create || JSON.stringify(model) !== JSON.stringify(baseline);
  const stale = draft.revision !== brain.revision;
  // The page around an embedded map keeps the draft; tell it each change.
  const onEmbeddedChange = embedded?.onChange;
  useEffect(() => {
    onEmbeddedChange?.(model);
  }, [model, onEmbeddedChange]);
  useEffect(() => {
    if (embedded) return;
    let failed = false;
    try {
      if (dirty) sessionStorage.setItem(key, JSON.stringify(draft));
      else sessionStorage.removeItem(key);
    } catch {
      failed = true;
    }
    const timer = window.setTimeout(() => setStorageError(failed), 0);
    return () => window.clearTimeout(timer);
  }, [draft, key, dirty, embedded]);
  useEffect(() => {
    function leave(event: BeforeUnloadEvent) {
      if (dirty && !embedded) event.preventDefault();
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty, embedded]);
  // Cmd/Ctrl+Z steps back through this session's map changes.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey) return;
      if (event.key.toLowerCase() !== "z" || !history.length || saving) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      const previous = history.at(-1)!;
      setHistory((h) => h.slice(0, -1));
      update(previous, false);
      setSelection(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  function update(next: Lifecycle, remember = true) {
    if (remember) setHistory((h) => [...h.slice(-29), model]);
    setDraft((d) => ({ ...d, model: clean(next) }));
    setError("");
  }
  // A person, tool, area… was just added to the folder from the map. The
  // draft was made from the folder before it, and only that new file
  // changed, so it carries on from the new revision.
  function carryOn(before: string, after: string) {
    setDraft((d) => (d.revision === before ? { ...d, revision: after } : d));
  }
  function patch(value: Partial<ProcessContainer>) {
    update({
      ...model,
      containers: model.containers.map((item) =>
        item.id === c.id ? { ...item, ...value } : item,
      ),
    });
  }
  // Sticky notes change from inside their card, sometimes twice in one
  // click (the text saves as a colour is chosen), so build on the latest
  // draft rather than this render's.
  const [editingSticky, setEditingSticky] = useState<string | null>(null);
  // A chip's menu open on a card (Paper ⑦: edit on the card).
  const [cardMenu, setCardMenu] = useState<CardMenuOpen | null>(null);
  // A checklist button in the step window: scroll to that field and put
  // the cursor in it.
  function jumpToField(key: string) {
    const target = document.querySelector<HTMLElement>(
      `.element-window [data-finish="${key}"]`,
    );
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target
      .querySelector<HTMLElement>(
        "textarea, input:not([type=checkbox]), select, button, [contenteditable=true]",
      )
      ?.focus({ preventScroll: true });
  }
  function changeSticky(
    id: string,
    change: (note: ProcessSticky) => ProcessSticky | null,
  ) {
    setHistory((h) => [...h.slice(-29), model]);
    setDraft((d) => ({
      ...d,
      model: clean({
        ...d.model,
        containers: d.model.containers.map((item) =>
          item.id !== c.id
            ? item
            : {
                ...item,
                stickies: (item.stickies ?? []).flatMap((note) => {
                  if (note.id !== id) return [note];
                  const next = change(note);
                  return next ? [next] : [];
                }),
              },
        ),
      }),
    }));
    setError("");
  }
  function enter(id: string, returning = false, faded = false) {
    // Fade this map out first; the next one draws itself in.
    if (!faded) return leaveMap(() => enter(id, returning, true));
    const nextCameras = { ...cameras };
    if (flow.current) nextCameras[c.id] = flow.current.getViewport();
    if (returning && stage.current) {
      delete nextCameras[c.id];
      const parent = model.containers.find((item) => item.id === id);
      const window =
        parent &&
        graphLayout(parent, model.containers).nodes.find(
          (node) => node.id === cid(c.id),
        );
      if (window)
        nextCameras[id] = parentCamera(
          window,
          stage.current.clientWidth,
          stage.current.clientHeight,
          nextCameras[id]?.zoom ?? 1,
        );
    }
    setCameras(nextCameras);
    motion.end();
    setFocus(id);
    setSelection(null);
    setChooser(false);
    setError("");
    const target = model.containers.find((item) => item.id === id);
    showInside(target?.parent ? id : null);
  }
  // The sidebar tree links into sub-processes of the map that's already open.
  const enterRef = useRef(enter);
  const focusedRef = useRef(c.id);
  useEffect(() => {
    enterRef.current = enter;
    focusedRef.current = c.id;
  });
  useEffect(() => {
    function follow() {
      const { inside } = mapParams();
      const root = model.containers.find((item) => !item.parent);
      const target =
        model.containers.find((item) => item.id === inside)?.id ?? root?.id;
      if (target && target !== focusedRef.current) enterRef.current(target);
    }
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [model.containers]);
  const path: ProcessContainer[] = [];
  let ancestor: ProcessContainer | undefined = c;
  while (ancestor && !path.some((item) => item.id === ancestor!.id)) {
    path.unshift(ancestor);
    ancestor = model.containers.find((item) => item.id === ancestor!.parent);
  }
  function center(): CanvasPosition {
    const rect = stage.current?.getBoundingClientRect();
    const point =
      rect && flow.current
        ? snapPoint(
            flow.current.screenToFlowPosition({
              x: rect.left + rect.width / 2 - 110,
              y: rect.top + rect.height / 2 - 64,
            }),
          )
        : { x: 0, y: 0 };
    while (
      nodes.some(
        (node) =>
          point.x < node.position.x + (node.width ?? 224) + 32 &&
          point.x + 352 > node.position.x &&
          point.y < node.position.y + (node.height ?? 128) + 32 &&
          point.y + 224 > node.position.y,
      )
    )
      point.y += 192;
    return point;
  }
  function add(
    kind: ElementKind,
    position = kind === "start" && nodes.length
      ? snapPoint({
          x: Math.min(...nodes.map((n) => n.position.x)) - 320,
          y: Math.min(...nodes.map((n) => n.position.y)),
        })
      : center(),
    from: string | null = null,
    to: string | null = null,
    handles?: LifecycleTransition["handles"],
  ) {
    setChooser(false);
    setError("");
    if (kind === "sticky") {
      const id = uid("note");
      patch({
        stickies: [
          ...(c.stickies ?? []),
          { id, text: "", color: "yellow", position },
        ],
      });
      setEditingSticky(id);
      return;
    }
    if (kind === "start") {
      setSelection({
        kind: "start",
        value: {
          id: uid("start"),
          event: newStartEvent("manual"),
          target: null,
          position,
        },
      });
    } else if (kind === "state") {
      const property = brain.objects
        .find((o) => o.id === c.object)
        ?.properties.find((p) => p.id === c.state_property);
      const available = property?.options?.find(
        (value) => !c.states.some((s) => s.value === value),
      );
      if (property?.type === "enum" && !available) {
        setError(
          "All values of this state property are already on the map. Add another value in the object's Properties first.",
        );
        return;
      }
      setSelection({
        kind: "state",
        value: {
          value: available ?? "",
          label: available ?? "",
          initial: !c.states.length,
          terminal: false,
          position,
        },
      });
    } else if (kind === "decision")
      setSelection({
        kind: "decision",
        value: {
          id: uid("decision"),
          at: null,
          question: "",
          decided_by: "agent",
          answers: ["Yes", "No"],
          position,
        },
        answers: [],
      });
    else if (kind === "reference")
      setSelection({
        kind: "reference",
        value: { id: uid("reference"), process: "", position },
      });
    else if (kind === "subprocess") {
      // A new process: drawn from scratch here, or mapped with the
      // Workmapper (the guided wizard). Inside the wizard's own map there's
      // only scratch.
      if (embedded)
        setSelection({
          kind: "container",
          value: { ...blankContainer("", c.id), position },
        });
      else setProcessChoice(position);
    }
    else
      setSelection({
        kind: "transition",
        value: {
          id: uid("transition"),
          title: "",
          ...(handles ? { handles } : {}),
          from,
          to,
          trigger: kind === "automation" ? "automatic" : "manual",
          action: null,
          step: null,
          notes: "",
          position,
        },
      });
  }
  // Describing a step: where it goes, asking the AI, and putting its draft
  // on the map (unsaved, ringed until kept).
  function startDescribing(position: CanvasPosition, edge: string | null) {
    setPlacing(false);
    setFresh(null);
    setSelection(null);
    setDescribe({ position, edge, text: "", phase: "typing" });
    // Close enough to read what you type.
    const zoom = Math.max(flow.current?.getZoom() ?? 1, 0.9);
    void flow.current?.setCenter(position.x + 184, position.y + 80, { zoom, duration: 300 });
  }
  function edgeMiddle(source: string, target: string): CanvasPosition | null {
    const a = flow.current?.getNode(source),
      b = flow.current?.getNode(target);
    if (!a || !b) return null;
    const aw = a.measured?.width ?? a.width ?? 320,
      ah = a.measured?.height ?? 120,
      bh = b.measured?.height ?? 120;
    return snapPoint({
      x: (a.position.x + aw + b.position.x) / 2 - 184,
      y: (a.position.y + ah / 2 + b.position.y + bh / 2) / 2 - 64,
    });
  }
  function cancelDescribing() {
    asking.current?.abort();
    asking.current = null;
    setDescribe(null);
  }
  function placeDraft(
    draft: StepDraft,
    allowed: string[] | null,
    from: { position: CanvasPosition; edge: string | null; text: string },
  ) {
    const { container, added } = applyDraft(c, draft, {
      insertion: insertionFor(c, from.edge),
      position: from.position,
      makeId: () => uid("transition"),
      allowed,
    });
    const before = model;
    update({
      ...model,
      containers: model.containers.map((item) => (item.id === c.id ? container : item)),
    });
    setFresh({
      ids: [...added.transitions.map(tid), ...added.states.map(sid)],
      states: added.states,
      before,
      position: from.position,
      edge: from.edge,
      text: from.text,
    });
    setDescribe(null);
  }
  async function askForStep() {
    if (!describe?.text.trim()) return;
    const current = { ...describe, phase: "working" as const, error: undefined };
    setDescribe(current);
    const controller = new AbortController();
    asking.current?.abort();
    asking.current = controller;
    try {
      const response = await fetch(
        `/api/describe-step?company=${encodeURIComponent(companyId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            process: process.id,
            text: current.text,
            container: c,
            insertion: insertionFor(c, current.edge),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The AI couldn't make the step.");
      if (controller.signal.aborted) return;
      placeDraft(result.draft, result.allowed ?? null, current);
    } catch (e) {
      if (controller.signal.aborted) return;
      setDescribe({
        ...current,
        phase: "error",
        error: e instanceof Error ? e.message : String(e),
      });
    } finally {
      if (asking.current === controller) asking.current = null;
    }
  }
  // No AI, or it failed: the line becomes an unfinished step, its words
  // kept as the step's instructions.
  function placeUnfinished() {
    if (!describe?.text.trim()) return;
    const words = describe.text.replace(/@/g, "").replace(/\s+/g, " ").trim();
    asking.current?.abort();
    placeDraft(
      {
        why: "",
        status_before: null,
        steps: [
          {
            kind: "action",
            title: words.split(" ").slice(0, 8).join(" "),
            who: null,
            by: null,
            agent: null,
            tools: [],
            inputs: [],
            outputs: [],
            instructions: words,
            status_after: null,
          },
        ],
      },
      null,
      describe,
    );
  }
  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPlacing(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [placing]);
  const layout = graphLayout(c, model.containers, measurements);
  // Cards are spaced by their measured size, so a crowded map can widen once
  // they're drawn. Fit it again then, unless the person has a saved view.
  const refitted = useRef<string | null>(null);
  const allMeasured = layout.nodes.every((n) => measurements[n.id]);
  useEffect(() => {
    if (refitted.current === c.id || !allMeasured || cameras[c.id]) return;
    refitted.current = c.id;
    if (layout.spread) void flow.current?.fitView(fitOptions);
    // Once per map, when its cards are first measured.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id, allMeasured]);
  const codes = codesOf(c);
  const stepCode = (id?: string | null) => (id ? codes.get(tid(id)) : undefined);
  const stateCode = (value?: string | null) =>
    value != null ? codes.get(sid(value)) : undefined;
  const stateName = (value?: string | null) =>
    c.states.find((s) => s.value === value)?.label;
  const nodes: GraphNode[] = [
    ...(c.starts ?? []).map((start): GraphNode => ({
      id: startId(start.id),
      type: "element",
      position: start.position ?? { x: -320, y: 0 },
      data: {
        kind: "start",
        code: codes.get(startId(start.id)),
        iconKind: start.event.kind,
        kindLabel: `Trigger · ${START_KINDS[start.event.kind]}`,
        askers:
          start.event.kind === "manual"
            ? (start.event.who ?? []).map(askerName).filter(Boolean)
            : undefined,
        title: startLabel(start, resolveName),
        subtitle:
          start.event.kind === "schedule"
            ? start.event.timezone
            : "Entry point",
        open: () =>
          setSelection({
            kind: "start",
            original: start.id,
            value: { ...start },
          }),
      },
    })),
    ...c.states.map((s, i): GraphNode => ({
      id: sid(s.value),
      type: "element",
      position: s.position ?? { x: i * 576, y: 0 },
      data: {
        kind: "state",
        code: codes.get(sid(s.value)),
        ...stateLook(s, c, codes),
        title: s.label,
        subtitle: s.initial
          ? "Initial state"
          : s.terminal
            ? "Completion state"
            : s.value,
        terminal: s.terminal,
        object: c.object,
        open: () =>
          setSelection({ kind: "state", original: s.value, value: { ...s } }),
      },
    })),
    ...c.transitions.map((t, i): GraphNode => {
      const a = c.states.findIndex((s) => s.value === t.from),
        b = c.states.findIndex((s) => s.value === t.to);
      const from = c.states[a]?.position ?? { x: Math.max(0, a) * 576, y: 0 },
        to = c.states[b]?.position ?? { x: Math.max(1, b) * 576, y: 0 };
      return {
        id: tid(t.id),
        type: "element",
        position: t.position ?? {
          x: (from.x + to.x) / 2,
          y: a >= 0 && b >= 0 ? (from.y + to.y) / 2 : 224 + i * 160,
        },
        data: {
          // One kind of step: who does it shows in its colour and icon.
          kind: "action",
          who: whoOf(t),
          review: isReview(t),
          code: stepCode(t.id),
          iconKind: isReview(t) ? "review" : (whoOf(t) ?? "action"),
          kindLabel: isReview(t)
            ? `Review${stepCode(t.after) ? ` · of ${stepCode(t.after)}` : ""}`
            : whoOf(t) === "ai"
              ? "Action · Automation"
              : whoOf(t) === "human"
                ? "Action · Manual"
                : "Action",
          links: (() => {
            if (isReview(t))
              return {
                approved: {
                  code: stateCode(t.to),
                  name: stateName(t.to) ?? "carries on",
                },
                changes: {
                  code: stepCode(t.after),
                  name: "back to it",
                },
              };
            const review = reviewOf(c.transitions, t.id);
            return review
              ? {
                  review: {
                    code: stepCode(review.id),
                    name: doerName(review) ?? "Who reviews?",
                  },
                }
              : undefined;
          })(),
          // No checklist on the card: it's in the step window, and the
          // count is at the foot of the map.
          step: stepCardInfo(t, c),
          display,
          edit: (field, target) => {
            const r = target.getBoundingClientRect();
            setCardMenu({
              field,
              stepId: t.id,
              anchor: { left: r.left, top: r.top, bottom: r.bottom },
            });
          },
          mentions: t.mentions,
          tools: (t.tools ?? []).map((id) => ({
            id,
            title: toolTitle(id),
          })),
          object:
            brain.actions.find((a) => a.id === t.action)?.object ?? c.object,
          title: t.title,
          subtitle:
            t.trigger === "automatic"
              ? "Automatic · proposed"
              : t.trigger === "external"
                ? "External change"
                : "Manual action",
          status: isCountedStep(t) ? stepStatus(t) : undefined,
          stepFile: cardFile(process.id, c.id, t),
          open: () =>
            setSelection({
              kind: "transition",
              original: t.id,
              value: { ...t },
            }),
        },
      };
    }),
    ...(c.references ?? []).map((ref, i): GraphNode => {
      const target = brain.processes.find((p) => p.id === ref.process)!;
      const root = target?.lifecycle?.containers.find((item) => !item.parent);
      return {
        id: rid(ref.id),
        type: "element",
        position: ref.position ?? { x: i * 480, y: 0 },
        data: {
          kind: "reference",
          group: brain.groups.find((g) => g.id === target?.group),
          title: target?.title ?? ref.process,
          usedIn: usedIn(ref.process, brain.processes).length,
          // Used in more than one place: say so, so an edit there isn't a
          // surprise here.
          subtitle:
            (usedIn(ref.process, brain.processes).length > 1
              ? `Used in ${usedIn(ref.process, brain.processes).length} Workmaps`
              : "") ||
            target?.cadence ||
            (root?.references?.length
              ? `${root.references.length} processes`
              : `${root?.states.length ?? 0} states · ${root?.transitions.length ?? 0} actions`),
          open: () =>
            openDefinitionEditor({ kind: "process", id: ref.process }),
          placement: () =>
            setSelection({
              kind: "reference",
              original: ref.id,
              value: { ...ref },
            }),
          enter: () => openReferenced(ref.process),
          preview: root
            ? miniature(root, target.lifecycle!.containers)
            : { nodes: [], edges: [] },
        },
      };
    }),
    ...children.map((child, i): GraphNode => ({
      id: cid(child.id),
      type: "element",
      position: child.position ?? { x: i * 320, y: 320 },
      data: {
        kind: "subprocess",
        // Its own area, else its process's.
        group: brain.groups.find((g) => g.id === (child.group ?? process.group)),
        pickArea: (group) =>
          update({
            ...model,
            containers: model.containers.map((item) =>
              item.id === child.id ? { ...item, group } : item,
            ),
          }),
        title: child.title,
        subtitle: `${child.states.length} states · ${child.transitions.length} actions`,
        open: () =>
          setSelection({
            kind: "container",
            original: child.id,
            value: { ...child },
          }),
        enter: () => enter(child.id),
        preview: miniature(child, model.containers),
      },
    })),
    // Decisions sit just after the state where the question is asked.
    ...(c.decisions ?? []).map((d): GraphNode => {
      const at =
        d.at == null ? undefined : layout.nodes.find((n) => n.id === sid(d.at!));
      return {
        id: did(d.id),
        type: "decision",
        position: d.position ?? {
          x: (at?.x ?? 0) + 224,
          y: at?.y ?? 0,
        },
        data: {
          kind: "decision",
          code: codes.get(did(d.id)),
          title: d.question,
          subtitle: decider(d),
          answers: answersOf(d, c.transitions),
          answerTargets: Object.fromEntries(
            answersOf(d, c.transitions).map((answer) => {
              const path = c.transitions.find(
                (t) => d.at != null && t.from === d.at && t.when?.trim() === answer,
              );
              return [
                answer,
                path ? { code: stepCode(path.id), name: referenceText(path.title) } : {},
              ];
            }),
          ),
          open: () =>
            setSelection({
              kind: "decision",
              original: d.id,
              value: { ...d, answers: answersOf(d, c.transitions) },
              answers: c.transitions
                .filter((t) => d.at != null && t.from === d.at && !t.optional)
                .map((t) => ({ ...t })),
            }),
        },
      };
    }),
    // Sticky notes, wherever they were put.
    ...(c.stickies ?? []).map(
      (note): GraphNode => ({
        id: kid(note.id),
        type: "sticky",
        position: note.position ?? { x: 0, y: 0 },
        data: {
          kind: "sticky",
          title: note.text,
          subtitle: "",
          open: () => setEditingSticky(note.id),
          sticky: {
            text: note.text,
            color: note.color ?? "yellow",
            editing: editingSticky === note.id,
            onText: (text) => {
              setEditingSticky(null);
              // A note left empty is removed; an unchanged one is left alone.
              if (!text.trim()) changeSticky(note.id, () => null);
              else if (text !== note.text)
                changeSticky(note.id, (n) => ({ ...n, text }));
            },
            onColor: (color) =>
              changeSticky(note.id, (n) => ({ ...n, color })),
            onRemove: () => {
              setEditingSticky(null);
              changeSticky(note.id, () => null);
            },
          },
        },
      }),
    ),
  ].map((node) => ({
    ...node,
    ...motion.appearance(node.id),
    position: (() => {
      const p = layout.nodes.find((item) => item.id === node.id);
      return p ? { x: p.x, y: p.y } : node.position;
    })(),
    measured: measurements[node.id],
    selected: selection
      ? node.id ===
        (selection.kind === "start"
          ? startId(selection.original ?? "")
          : selection.kind === "state"
            ? sid(selection.original ?? "")
            : selection.kind === "transition"
              ? tid(selection.original ?? "")
              : selection.kind === "reference"
                ? rid(selection.original ?? "")
                : selection.kind === "decision"
                  ? did(selection.original ?? "")
                  : cid(selection.original ?? ""))
      : false,
    width: ["subprocess", "reference"].includes(node.data.kind)
      ? 320
      : node.data.kind === "decision"
        ? CARD_WIDTH.decision
        : node.data.kind === "state"
          ? node.data.stateKind === "pill"
            ? undefined
            : CARD_WIDTH.state
          : node.data.kind === "start"
            ? CARD_WIDTH.start
            : CARD_WIDTH.action,
    // Cards grow to fit their rows; a pill keeps a fixed slot so the lines
    // in and out stay straight; processes are fixed.
    height: ["subprocess", "reference"].includes(node.data.kind)
      ? 192
      : node.data.kind === "state" && node.data.stateKind === "pill"
        ? 128
        : undefined,
    ariaLabel: `${referenceText(node.data.title)}, ${labels[node.data.kind]}. Drag to move; Enter to edit.`,
  }));
  const decisionAt = new Map(
    (c.decisions ?? []).flatMap((d) => (d.at == null ? [] : [[d.at, d] as const])),
  );
  const edges: Edge[] = c.transitions.flatMap((t) =>
    [
      // A review comes straight after the action it checks.
      ...(t.after && c.transitions.some((x) => x.id === t.after)
        ? [{ id: `${t.id}:in`, source: tid(t.after), target: tid(t.id) }]
        : []),
      ...(t.from === null
        ? []
        : [
            {
              id: `${t.id}:in`,
              // A path answering a decision leaves the diamond, not the state.
              source:
                decisionAt.has(t.from) && !t.optional
                  ? did(decisionAt.get(t.from)!.id)
                  : sid(t.from),
              target: tid(t.id),
            },
          ]),
      ...(t.to === null
        ? []
        : [{ id: `${t.id}:out`, source: tid(t.id), target: sid(t.to) }]),
    ].map((edge) => {
      const a = nodes.find((node) => node.id === edge.source)!,
        b = nodes.find((node) => node.id === edge.target)!;
      const viaDecision = a.data.kind === "decision";
      // Answers leave the diamond on its right, keeping the question below
      // it clear.
      const answerPort =
        viaDecision && t.when && a.data.answers?.includes(t.when.trim())
          ? `answer:${t.when.trim()}`
          : null;
      // A review is reached from its action's Review row, and carries on
      // from its own Approved row.
      const reviewLink =
        t.review && t.after && edge.source === tid(t.after) && edge.id.endsWith(":in");
      const approvedLink = t.review && edge.id.endsWith(":out");
      const ports: [string, string] = reviewLink
        ? ["review", "left"]
        : approvedLink
          ? ["approved", automaticPorts(a.position, b.position)[1]]
          : viaDecision
        ? [answerPort ?? "right", automaticPorts(a.position, b.position)[1]]
        : transitionPorts(
            t,
            edge.id.endsWith(":in") ? "input" : "output",
            a.position,
            b.position,
          );
      // The answer on the line (Yes, No), or what sets off an optional extra.
      // An answer leaving its own dot is already labelled on the decision.
      const why =
        edge.id.endsWith(":in") && !answerPort && (viaDecision || t.optional)
          ? (t.when ?? (t.default ? "Otherwise" : ""))
          : "";
      return {
        ...edge,
        sourceHandle: ports[0],
        targetHandle: ports[1],
        type: "smoothstep",
        pathOptions: { borderRadius: 12 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: "#202020",
          width: 14,
          height: 14,
        },
        style: {
          stroke: "#202020",
          strokeWidth: 1.5,
          ...(t.optional && edge.id.endsWith(":in")
            ? { strokeDasharray: "5 5" }
            : {}),
        },
        ...(why
          ? {
              label: why,
              labelStyle: { fontSize: 12, fontWeight: 600, fill: "#0a0a0a" },
              labelBgStyle: { fill: "#ffffff", stroke: "#e5e5e5" },
              labelBgPadding: [6, 3] as [number, number],
              labelBgBorderRadius: 6,
            }
          : {}),
        // What the step hands on, on the arrow leaving it.
        ...(edge.id.endsWith(":out") && handover(process.id, c.id, t.id)
          ? {
              label: handover(process.id, c.id, t.id),
              labelStyle: { fontSize: 10, fill: "#404040", fontFamily: "JetBrains Mono, ui-monospace, monospace" },
              labelBgStyle: { fill: "#ffffff", fillOpacity: 0.9 },
              labelBgPadding: [4, 2] as [number, number],
              labelBgBorderRadius: 4,
            }
          : {}),
      };
    }),
  );
  // Changes needed: a dashed line from a review back to its action, below
  // the path so it never crosses it.
  edges.push(
    ...c.transitions.flatMap((t) => {
      if (!t.review || !t.after) return [];
      const from = nodes.find((n) => n.id === tid(t.id)),
        to = nodes.find((n) => n.id === tid(t.after!));
      if (!from || !to) return [];
      return [
        {
          id: `${t.id}:back`,
          source: from.id,
          target: to.id,
          sourceHandle: "changes",
          targetHandle: "bottom",
          type: "smoothstep",
          pathOptions: { borderRadius: 12, offset: 40 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: "#c2410c",
            width: 14,
            height: 14,
          },
          style: { stroke: "#c2410c", strokeWidth: 1.5, strokeDasharray: "5 4" },
        },
      ];
    }),
  );
  edges.push(
    ...(c.decisions ?? []).flatMap((d): Edge[] => {
      if (d.at == null) return [];
      const from = nodes.find((n) => n.id === sid(d.at!)),
        to = nodes.find((n) => n.id === did(d.id));
      if (!from || !to) return [];
      const ports = automaticPorts(from.position, to.position);
      return [
        {
          id: `ask:${d.id}`,
          source: from.id,
          target: to.id,
          sourceHandle: ports[0],
          targetHandle: "left",
          type: "smoothstep",
          
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: "#202020",
            width: 14,
            height: 14,
          },
          style: { stroke: "#202020", strokeWidth: 1.5 },
        },
      ];
    }),
  );
  edges.push(
    ...(c.starts ?? []).flatMap((start): Edge[] => {
      const from = nodes.find((n) => n.id === startId(start.id)),
        to = nodes.find((n) => n.id === start.target);
      if (!from || !to) return [];
      const ports = start.handles ?? automaticPorts(from.position, to.position);
      return [
        {
          id: `entry:${start.id}`,
          source: from.id,
          target: to.id,
          sourceHandle: ports[0],
          targetHandle: ports[1],
          type: "smoothstep",
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: "#202020",
            width: 14,
            height: 14,
          },
          style: { stroke: "#202020", strokeWidth: 1.5 },
        },
      ];
    }),
  );
  edges.push(
    ...(c.handoffs ?? []).map((h): DiagramEdge => {
      const from = nodes.find((n) => n.id === h.from)!,
        to = nodes.find((n) => n.id === h.to)!;
      const ports = automaticPorts(from.position, to.position);
      return {
        id: `handoff:${h.id}`,
        source: h.from,
        target: h.to,
        sourceHandle: ports[0],
        targetHandle: ports[1],
        type: "veroni",
        // A plain "comes next" link between a process and a step has no name.
        label: h.title ? <ReferenceText text={h.title} links={false} /> : undefined,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: "#181818",
          width: 12,
          height: 12,
        },
        style: { strokeDasharray: h.kind === "feedback" ? "5 4" : undefined },
        data: {
          quiet: !h.title,
          plainLabel: referenceText(h.title) || "Comes next",
          open: () => {
            setError("");
            setSelection({ kind: "handoff", original: h.id, value: { ...h } });
          },
        },
      };
    }),
  );
  function changeNodes(changes: NodeChange<GraphNode>[]) {
    const dims = changes.filter((ch) => ch.type === "dimensions");
    if (dims.length)
      setMeasurements((prev) => ({
        ...prev,
        ...Object.fromEntries(
          dims.flatMap((ch) => (ch.dimensions ? [[ch.id, ch.dimensions]] : [])),
        ),
      }));
    const moves = changes.flatMap((ch) =>
      ch.type === "position" && ch.position
        ? [[ch.id, snapPoint(ch.position)] as const]
        : [],
    );
    if (!moves.length || saving) return;
    // A crowded map is shown spread out (see spreadNodes); moving anything
    // saves the whole spread layout, so the rest stays where it's shown.
    const positions = new Map<string, { x: number; y: number }>([
      ...(layout.spread
        ? layout.nodes.map((n) => [n.id, { x: n.x, y: n.y }] as const)
        : []),
      ...moves,
    ]);
    // Moves made while dragging are saved when the card is dropped.
    if (dragStart.current)
      for (const [id, point] of positions) dragMoves.current.set(id, point);
    update(placeNodes(model, positions), false);
  }
  // A map with these cards moved to these places (cards in the open process
  // and the processes shown on it).
  function placeNodes(
    m: Lifecycle,
    positions: Map<string, { x: number; y: number }>,
  ): Lifecycle {
    return {
      ...m,
      containers: m.containers.map((item) => ({
        ...item,
        ...(positions.has(cid(item.id))
          ? { position: positions.get(cid(item.id)) }
          : {}),
        ...(item.id === c.id
          ? {
              starts: (item.starts ?? []).map((start) =>
                positions.has(startId(start.id))
                  ? { ...start, position: positions.get(startId(start.id)) }
                  : start,
              ),
              decisions: item.decisions?.map((d) =>
                positions.has(did(d.id))
                  ? { ...d, position: positions.get(did(d.id)) }
                  : d,
              ),
              stickies: item.stickies?.map((note) =>
                positions.has(kid(note.id))
                  ? { ...note, position: positions.get(kid(note.id)) }
                  : note,
              ),
              references: (item.references ?? []).map((r) =>
                positions.has(rid(r.id))
                  ? { ...r, position: positions.get(rid(r.id)) }
                  : r,
              ),
              states: item.states.map((s) =>
                positions.has(sid(s.value))
                  ? { ...s, position: positions.get(sid(s.value)) }
                  : s,
              ),
              transitions: item.transitions.map((t) =>
                positions.has(tid(t.id))
                  ? { ...t, position: positions.get(tid(t.id)) }
                  : t,
              ),
            }
          : {}),
      })),
    };
  }
  function connect(connection: Connection) {
    // Decisions: a state connects into one (where it's asked), and an
    // answer's dot connects out to the step, or state, it leads to.
    const decision = (id: string) =>
      (c.decisions ?? []).find((d) => did(d.id) === id);
    const intoDecision = decision(connection.target) ?? decision(connection.source);
    const otherEnd =
      intoDecision && did(intoDecision.id) === connection.target
        ? connection.source
        : connection.target;
    const answerHandle = [connection.sourceHandle, connection.targetHandle].find((h) =>
      h?.startsWith("answer:"),
    );
    if (intoDecision && !answerHandle) {
      const state = c.states.find((s) => sid(s.value) === otherEnd);
      if (!state || state.terminal) {
        setError("Connect a state into a decision: the question is asked there.");
        return;
      }
      if ((c.decisions ?? []).some((d) => d.id !== intoDecision.id && d.at === state.value)) {
        setError(`“${state.label}” already has a decision.`);
        return;
      }
      patch({
        decisions: (c.decisions ?? []).map((d) =>
          d.id === intoDecision.id ? { ...d, at: state.value } : d,
        ),
      });
      return;
    }
    if (intoDecision && answerHandle) {
      const answer = answerHandle.slice("answer:".length);
      const at = intoDecision.at;
      if (at == null) {
        setError("Connect a state into the decision first: that's where it's asked.");
        return;
      }
      const step = c.transitions.find((t) => tid(t.id) === otherEnd);
      const state = c.states.find((s) => sid(s.value) === otherEnd);
      // Only one step per answer: the answer moves to the new one.
      const others = c.transitions.map((t) =>
        t.from === at && t.when?.trim() === answer ? { ...t, when: undefined } : t,
      );
      if (step) {
        patch({
          transitions: others.map((t) =>
            t.id === step.id ? { ...t, from: at, when: answer, handles: undefined } : t,
          ),
        });
        return;
      }
      if (state && state.value !== at) {
        const d = nodes.find((n) => n.id === did(intoDecision.id))?.position ?? { x: 0, y: 0 };
        const to = nodes.find((n) => n.id === sid(state.value))?.position ?? d;
        patch({
          transitions: [
            ...others,
            {
              id: uid("transition"),
              title: "New step",
              from: at,
              to: state.value,
              trigger: "manual",
              action: null,
              step: null,
              notes: "",
              when: answer,
              position: snapPoint({ x: (d.x + to.x) / 2, y: (d.y + to.y) / 2 }),
            },
          ],
        });
        return;
      }
      setError("Drag an answer onto the step, or the state, it leads to.");
      return;
    }
    const start = (c.starts ?? []).find(
      (s) => startId(s.id) === connection.source,
    );
    if (connection.target.startsWith("start:")) {
      setError(
        "Start is an entry point. Connect from it to a state, action or process.",
      );
      return;
    }
    if (
      start &&
      nodes.some((n) => n.id === connection.target && n.data.kind !== "start")
    ) {
      patch({
        starts: (c.starts ?? []).map((s) =>
          s.id === start.id
            ? {
                ...s,
                target: connection.target,
                handles: [
                  (connection.sourceHandle ?? "right") as PortSide,
                  (connection.targetHandle ?? "left") as PortSide,
                ],
              }
            : s,
        ),
      });
      return;
    }
    const processNodes = new Set([
      ...children.map((item) => cid(item.id)),
      ...(c.references ?? []).map((r) => rid(r.id)),
    ]);
    if (
      processNodes.has(connection.source) &&
      processNodes.has(connection.target) &&
      connection.source !== connection.target
    ) {
      setSelection({
        kind: "handoff",
        value: {
          id: uid("handoff"),
          title: "",
          from: connection.source,
          to: connection.target,
          kind: "handoff",
          object: null,
          notes: "",
        },
      });
      return;
    }
    const sourceState = c.states.find(
        (s) => sid(s.value) === connection.source,
      ),
      targetState = c.states.find((s) => sid(s.value) === connection.target);
    const sourceAction = c.transitions.find(
        (t) => tid(t.id) === connection.source,
      ),
      targetAction = c.transitions.find((t) => tid(t.id) === connection.target);
    if (
      sourceState &&
      targetState &&
      sourceState !== targetState &&
      !sourceState.terminal
    ) {
      add("action", center(), sourceState.value, targetState.value, {
        input: [(connection.sourceHandle ?? "right") as PortSide, "left"],
        output: ["right", (connection.targetHandle ?? "left") as PortSide],
      });
      return;
    }
    if (
      sourceState &&
      targetAction &&
      !sourceState.terminal &&
      sourceState.value !== targetAction.to
    ) {
      setSelection({
        kind: "transition",
        original: targetAction.id,
        value: {
          ...targetAction,
          from: sourceState.value,
          handles: {
            ...targetAction.handles,
            input: [
              (connection.sourceHandle ?? "right") as PortSide,
              (connection.targetHandle ?? "left") as PortSide,
            ],
          },
        },
      });
      return;
    }
    if (
      sourceAction &&
      targetState &&
      sourceAction.from !== targetState.value
    ) {
      setSelection({
        kind: "transition",
        original: sourceAction.id,
        value: {
          ...sourceAction,
          to: targetState.value,
          handles: {
            ...sourceAction.handles,
            output: [
              (connection.sourceHandle ?? "right") as PortSide,
              (connection.targetHandle ?? "left") as PortSide,
            ],
          },
        },
      });
      return;
    }
    setError(
      "Connect a state to an action, or an action to a different state. Subprocesses have their own map.",
    );
  }
  // An action (not a review, not a change in another tool) opens as its map
  // card opened up (Paper: "Workmap · action window review", ⑤).
  const actionLayout =
    selection?.kind === "transition" &&
    !selection.value.review &&
    selection.value.trigger !== "external";
  /** Who reviews the step in the window: as changed here, or as on the map. */
  function reviewerOf(sel: Extract<Selection, { kind: "transition" }>) {
    if (sel.reviewer !== undefined) return sel.reviewer;
    const existing = sel.original ? reviewOf(c.transitions, sel.original) : undefined;
    if (existing) return existing.by ?? "";
    return sel.value.approval ?? null;
  }
  /** Saves the step to the map, then opens its review. */
  function openReview(sel: Extract<Selection, { kind: "transition" }>) {
    const review = reviewOf(c.transitions, sel.value.id);
    if (!review || !apply()) return;
    const by = sel.reviewer !== undefined ? sel.reviewer || null : review.by;
    setSelection({ kind: "transition", original: review.id, value: { ...review, by } });
  }
  function apply(event?: React.FormEvent): boolean {
    event?.preventDefault();
    if (!selection) return false;
    if (selection.kind === "start") {
      patch({
        starts: selection.original
          ? (c.starts ?? []).map((s) =>
              s.id === selection.original ? selection.value : s,
            )
          : [...(c.starts ?? []), selection.value],
      });
    } else if (selection.kind === "state") {
      const s = {
        ...selection.value,
        value: selection.value.value.trim(),
        label: selection.value.label.trim(),
      };
      if (!s.value || !s.label) {
        setError("Give the state a name and value.");
        return false;
      }
      if (
        c.states.some(
          (item) => item.value === s.value && item.value !== selection.original,
        )
      ) {
        setError("This state value is already on the map.");
        return false;
      }
      if (
        s.terminal &&
        c.transitions.some((t) => t.from === selection.original)
      ) {
        setError(
          "Remove outgoing connections before marking this a completion state.",
        );
        return false;
      }
      patch({
        states:
          selection.original === undefined
            ? [...c.states, s]
            : c.states.map((item) =>
                item.value === selection.original ? s : item,
              ),
        starts: (c.starts ?? []).map((start) =>
          start.target === sid(selection.original ?? "")
            ? { ...start, target: sid(s.value) }
            : start,
        ),
        transitions: c.transitions.map((t) => ({
          ...t,
          from: t.from === selection.original ? s.value : t.from,
          to: t.to === selection.original ? s.value : t.to,
        })),
      });
    } else if (selection.kind === "transition") {
      const t = { ...selection.value, title: selection.value.title.trim() };
      // Instructions keep only lines with words in them.
      const instructions = (t.instructions ?? [])
        .map((line) => line.trim())
        .filter(Boolean);
      if (instructions.length) t.instructions = instructions;
      else delete t.instructions;
      if (t.from && t.from === t.to) {
        setError("Choose different input and output states.");
        return false;
      }
      const action = brain.actions.find((a) => a.id === t.action);
      if (
        action &&
        (action.object !== c.object ||
          (t.to &&
            !action.effects.some(
              (e) => e.property === c.state_property && e.set === t.to,
            )) ||
          (t.from &&
            action.preconditions.some(
              (p) => p.property === c.state_property && p.equals !== t.from,
            )))
      ) {
        setError(
          "The linked action does not match these states. Choose a compatible action or leave it unlinked while drafting.",
        );
        return false;
      }
      // An older sign-off (`approval`) becomes a review step once the step
      // is saved here.
      const reviewer =
        selection.reviewer !== undefined
          ? selection.reviewer
          : t.approval && !t.review
            ? t.approval
            : undefined;
      if (reviewer !== undefined) delete t.approval;
      let transitions = selection.original
        ? c.transitions.map((item) =>
            item.id === selection.original ? t : item,
          )
        : [...c.transitions, t];
      // "Needs review" puts a review on the arrow after this step, changes
      // who does it, or takes it off again.
      if (reviewer !== undefined && !t.review) {
        const existing = reviewOf(transitions, t.id);
        if (reviewer === null) {
          if (existing) transitions = removeReview(transitions, existing.id);
        } else if (existing)
          transitions = transitions.map((x) =>
            x.id === existing.id ? { ...x, by: reviewer || null } : x,
          );
        else {
          const id = uid("review");
          transitions = addReview(transitions, t.id, id, reviewer);
          // Make room: the review takes the place straight after the action
          // and everything to its right moves along, so the path still
          // reads left to right.
          const at = t.position;
          if (at) {
            const room = 288;
            const along = <T extends { position?: CanvasPosition }>(item: T) =>
              item.position && item.position.x > at.x
                ? { ...item, position: { ...item.position, x: item.position.x + room } }
                : item;
            transitions = transitions.map((x) =>
              x.id === id
                ? { ...x, position: { x: at.x + room, y: at.y } }
                : along(x),
            );
            patch({
              transitions,
              states: c.states.map(along),
              starts: (c.starts ?? []).map(along),
              decisions: (c.decisions ?? []).map(along),
              references: (c.references ?? []).map(along),
            });
            setSelection(null);
            return true;
          }
        }
      }
      patch({ transitions });
    } else if (selection.kind === "reference") {
      if (
        !selection.value.process ||
        referenceWouldCycle(selection.value.process, process.id)
      ) {
        setError("Choose a process that does not create a circular hierarchy.");
        return false;
      }
      patch({
        references: selection.original
          ? (c.references ?? []).map((r) =>
              r.id === selection.original ? selection.value : r,
            )
          : [...(c.references ?? []), selection.value],
      });
    } else if (selection.kind === "decision") {
      const d = { ...selection.value, question: selection.value.question.trim() };
      if (!d.question) {
        setError("Write the question this decision asks.");
        return false;
      }
      if (!d.from?.trim()) delete d.from;
      // A person picks: nothing about AI's instructions is kept.
      if (d.decided_by === "person")
        for (const key of ["source", "skill", "note", "ask", "rules"] as const)
          delete d[key];
      if (d.source && d.source !== "written") delete d.rules;
      if (!d.note?.trim()) delete d.note;
      if (d.skill === null) delete d.skill;
      if (!d.file?.trim()) {
        delete d.file;
        delete d.summary;
      }
      const labels = (d.answers ?? []).map((a) => a.trim()).filter(Boolean);
      if (new Set(labels).size !== labels.length) {
        setError("Give each answer a different name.");
        return false;
      }
      if (labels.length) d.answers = labels;
      else delete d.answers;
      const answers = new Map(selection.answers.map((t) => [t.id, t]));
      patch({
        decisions: selection.original
          ? (c.decisions ?? []).map((x) => (x.id === selection.original ? d : x))
          : [...(c.decisions ?? []), d],
        // Answers renamed, removed or made the default here.
        transitions: c.transitions.map((t) => answers.get(t.id) ?? t).map((t) => {
          const next = { ...t };
          if (!next.when?.trim()) delete next.when;
          if (!next.default) delete next.default;
          return next;
        }),
      });
    } else if (selection.kind === "handoff") {
      patch({
        handoffs: selection.original
          ? (c.handoffs ?? []).map((h) =>
              h.id === selection.original ? selection.value : h,
            )
          : [...(c.handoffs ?? []), selection.value],
      });
    } else {
      const value = { ...selection.value, title: selection.value.title.trim() };
      const property = brain.objects
        .find((o) => o.id === value.object)
        ?.properties.find((p) => p.id === value.state_property);
      if (
        property?.type === "enum" &&
        value.states.some(
          (s) => !property.options?.some((value) => value === s.value),
        )
      ) {
        setError(
          "Existing states do not match this property's values. Update the states or choose a compatible property.",
        );
        return false;
      }
      if (
        (value.object !==
          model.containers.find((item) => item.id === value.id)?.object ||
          value.state_property !==
            model.containers.find((item) => item.id === value.id)
              ?.state_property) &&
        value.transitions.some((t) => t.action)
      ) {
        setError(
          "Unlink existing ontology actions before changing the object binding.",
        );
        return false;
      }
      update({
        ...model,
        containers: selection.original
          ? model.containers.map((item) =>
              item.id === selection.original ? value : item,
            )
          : [...model.containers, value],
      });
    }
    const isNew = selection.original === undefined;
    setSelection(null);
    if (isNew)
      window.setTimeout(() => void flow.current?.fitView(fitOptions), 60);
    return true;
  }
  /** The settings that belong to a step's arrow (Paper: they move to the
   * connector later): its answer, default or optional, the business action,
   * an older instructions file, and notes. */
  function arrowFields(sel: Extract<Selection, { kind: "transition" }>) {
    return (
      <>
                          <WindowField
                            label="Business action"
                            optional
                            hint="The action defined in Building blocks that records this change, like Record payment setting an invoice to Paid. It's a definition only; nothing runs."
                          >
                            <ChoiceSelect
                              label="Business action"
                              disabled={
                                sel.value.trigger === "external" ||
                                !c.state_property
                              }
                              value={sel.value.action ?? ""}
                              onChange={(action) =>
                                setSelection({
                                  ...sel,
                                  value: {
                                    ...sel.value,
                                    action: action || null,
                                  },
                                })
                              }
                              options={[
                                { value: "", label: "Not linked yet" },
                                ...brain.actions
                                  .filter(
                                    (a) =>
                                      a.object === c.object &&
                                      a.effects.some(
                                        (e) => e.property === c.state_property,
                                      ),
                                  )
                                  .map((a) => ({
                                    value: a.id,
                                    label: a.name,
                                    icon: <ArrowRight />,
                                  })),
                              ]}
                            />
                          </WindowField>
                          <WindowField
                            label="Answer"
                            optional
                            hint="When a decision comes before this step: the answer that leads here, like Yes or No. Shown on the line."
                          >
                            <input
                              aria-label="Answer"
                              placeholder="Yes"
                              value={sel.value.when ?? ""}
                              onChange={(e) => {
                                const next = { ...sel.value };
                                if (e.target.value) next.when = e.target.value;
                                else delete next.when;
                                setSelection({ ...sel, value: next });
                              }}
                            />
                          </WindowField>
                          <div className="window-checks">
                            {(
                              [
                                ["default", "The default path", "Taken when no other answer applies."],
                                ["optional", "Optional extra", "May not happen at all; the arrow is dashed."],
                              ] as const
                            ).map(([key, label, hint]) => (
                              <label key={key}>
                                <input
                                  type="checkbox"
                                  checked={!!sel.value[key]}
                                  onChange={(e) => {
                                    const next = { ...sel.value };
                                    if (e.target.checked) {
                                      next[key] = true;
                                      delete next[key === "default" ? "optional" : "default"];
                                    } else delete next[key];
                                    setSelection({ ...sel, value: next });
                                  }}
                                />
                                <span>
                                  {label}
                                  <small>{hint}</small>
                                </span>
                              </label>
                            ))}
                          </div>
                          <WindowField
                            label="File this step follows"
                            optional
                            hint="A path inside the folder, such as a skill's stage file. The step shows that file and its summary instead of typed instructions."
                          >
                            <input
                              aria-label="File this step follows"
                              placeholder="skills/my-skill/stages/01-research/CONTEXT.md"
                              value={sel.value.file ?? ""}
                              onChange={(e) => {
                                const file = e.target.value.trim();
                                const next = { ...sel.value };
                                if (file) next.file = file;
                                else {
                                  delete next.file;
                                  delete next.summary;
                                }
                                setSelection({ ...sel, value: next });
                              }}
                            />
                          </WindowField>
                          {process.steps.length > 0 && (
                            <WindowField
                              label="Instructions file"
                              optional
                              hint="An older, separate instructions file for this step. New instructions go in the list on the right."
                            >
                              <ChoiceSelect
                                label="Instructions file"
                                value={sel.value.step ?? ""}
                                onChange={(step) =>
                                  setSelection({
                                    ...sel,
                                    value: {
                                      ...sel.value,
                                      step: step || null,
                                    },
                                  })
                                }
                                options={[
                                  { value: "", label: "No file linked" },
                                  ...process.steps.map((s) => ({
                                    value: s.id,
                                    label: referenceText(s.title),
                                    icon: <FileText />,
                                  })),
                                ]}
                              />
                            </WindowField>
                          )}
                          <WindowField label="Conditions and notes" optional>
                            <ReferenceInput
                              label="Notes"
                              multiline
                              value={sel.value.notes}
                              onChange={(notes) =>
                                setSelection({
                                  ...sel,
                                  value: { ...sel.value, notes },
                                })
                              }
                            />
                          </WindowField>
                          {(sel.value.step || sel.value.action) && (
                            <div className="window-chips">
                              {sel.value.step && (
                                <button
                                  type="button"
                                  className="window-chip-add"
                                  onClick={() => {
                                    const step = sel.value.step!;
                                    setSelection(null);
                                    onOpenStep(step);
                                  }}
                                >
                                  Open instructions file
                                </button>
                              )}
                              {sel.value.action && (
                                <EditorButton
                                  kind="action"
                                  id={sel.value.action}
                                  label="Edit business action"
                                />
                              )}
                            </div>
                          )}
      </>
    );
  }
  function remove() {
    if (!selection?.original) return;
    if (selection.kind === "start")
      patch({
        starts: (c.starts ?? []).filter((s) => s.id !== selection.original),
      });
    const disconnectStarts = (target: string) =>
      (c.starts ?? []).map((s) =>
        s.target === target ? { ...s, target: null, handles: undefined } : s,
      );
    if (selection.kind === "reference")
      patch({
        starts: disconnectStarts(rid(selection.original)),
        references: (c.references ?? []).filter(
          (r) => r.id !== selection.original,
        ),
        handoffs: (c.handoffs ?? []).filter(
          (h) =>
            h.from !== rid(selection.original!) &&
            h.to !== rid(selection.original!),
        ),
      });
    if (selection.kind === "handoff")
      patch({
        handoffs: (c.handoffs ?? []).filter((h) => h.id !== selection.original),
      });
    if (selection.kind === "decision")
      patch({
        decisions: (c.decisions ?? []).filter((d) => d.id !== selection.original),
      });
    if (selection.kind === "state")
      patch({
        starts: disconnectStarts(sid(selection.original)),
        states: c.states.filter((s) => s.value !== selection.original),
        transitions: c.transitions.map((t) => ({
          ...t,
          from: t.from === selection.original ? null : t.from,
          to: t.to === selection.original ? null : t.to,
        })),
      });
    if (selection.kind === "transition") {
      const gone = c.transitions.find((t) => t.id === selection.original);
      // A review comes off the path and its action leads on again; an
      // action takes its review with it.
      const review = reviewOf(c.transitions, selection.original);
      patch({
        starts: disconnectStarts(tid(selection.original)),
        transitions: gone?.review
          ? removeReview(c.transitions, gone.id)
          : c.transitions.filter(
              (t) => t.id !== selection.original && t.id !== review?.id,
            ),
      });
    }
    if (selection.kind === "container" && selection.original !== c.id) {
      const ids = new Set([selection.original]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const item of model.containers)
          if (item.parent && ids.has(item.parent) && !ids.has(item.id)) {
            ids.add(item.id);
            changed = true;
          }
      }
      update({
        ...model,
        containers: model.containers
          .filter((item) => !ids.has(item.id))
          .map((item) => ({
            ...item,
            starts: (item.starts ?? []).map((s) =>
              [...ids].some((id) => s.target === cid(id))
                ? { ...s, target: null, handles: undefined }
                : s,
            ),
            handoffs: (item.handoffs ?? []).filter(
              (h) =>
                ![...ids].some((id) => h.from === cid(id) || h.to === cid(id)),
            ),
          })),
      });
    }
    setSelection(null);
  }
  function discard() {
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* Canonical reset still works in memory. */
    }
    // Back to the map as last saved, including dropped cards.
    setDraft({ model: saved.current.model, revision: brain.revision });
    setBaseline(saved.current.model);
    setHistory([]);
    setSelection(null);
    setError("");
  }
  // Writes this map to the process's file and returns the new revision.
  async function writeMap(m: Lifecycle, revision: string) {
    // Rules and descriptions written in windows are saved as their own files.
    // Every node gets its code (A4, S2…) the first time it's saved.
    const coded = clean(m);
    const prompted = withPromptFiles(process.id, {
      ...coded,
      containers: coded.containers.map(assignCodes),
    });
    const response = await fetch("/api/brain/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company: companyId,
        revision,
        kind: "process",
        mode: create ? "create" : "edit",
        id: process.id,
        fields: {
          ...(create
            ? {
                title: process.title,
                summary: process.summary,
                purpose: process.purpose,
                trigger: process.trigger,
                process_role: "company-root",
                body: "Company process map. References existing process definitions; no execution is implied.",
              }
            : {}),
          lifecycle: prompted.lifecycle,
        },
        files: prompted.files,
      }),
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error ?? "Could not save the process.");
    return result.revision as string;
  }
  // Dropping a card saves where it now sits, straight away and without
  // reloading. Only the moves are written, on top of the saved map: other
  // changes still wait for Save. Drops save one after another.
  const placesSaving = useRef<Promise<void>>(Promise.resolve());
  const saved = useRef({ model: baseline, revision: draft.revision });
  useEffect(() => {
    saved.current = { model: baseline, revision: draft.revision };
  }, [baseline, draft.revision]);
  function savePlaces(positions: Map<string, { x: number; y: number }>) {
    if (create || embedded || viewOnly || stale || !positions.size) return;
    placesSaving.current = placesSaving.current.then(async () => {
      const before = saved.current;
      const next = placeNodes(before.model, positions);
      if (JSON.stringify(next) === JSON.stringify(before.model)) return;
      // Shown as saved straight away, so the save bar doesn't flash.
      setBaseline(next);
      let revision: string;
      try {
        revision = await writeMap(next, before.revision);
      } catch (e) {
        // The move stays in the draft, so Save can still keep it.
        saved.current = before;
        setBaseline(before.model);
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
      // The app's copy of the workspace now matches the files, so the map
      // isn't shown as changed on disk and other pages show the new places.
      // If that fails, the map says it changed on disk and offers a reload.
      await refreshCompanySnapshot().catch(() => {});
      saved.current = { model: next, revision };
      setDraft((d) => ({ ...d, revision }));
      setError("");
    });
  }
  async function save() {
    setSaving(true);
    setError("");
    try {
      // A drop still being saved goes first, so the revision is current.
      await placesSaving.current;
      await writeMap(model, saved.current.revision);
      // Reload the compiled snapshot so ontology references and revision checks stay authoritative.
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* The canonical save succeeded independently of draft storage. */
      }
      setBaseline(model);
      window.setTimeout(() => window.location.reload(), 50);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }
  const stateProperty = brain.objects
    .find((o) => o.id === c.object)
    ?.properties.find((p) => p.id === c.state_property);
  const info = selection && windowInfo(selection, c.id);
  // The map's cards, plus the card being described and the bar under new
  // steps. New steps wear a ring until they're kept.
  const freshFirst = fresh && nodes.find((n) => n.id === fresh.ids[0]);
  const magic = useCanvasMagic({
    scope: `${process.id}/${c.id}`,
    edges,
    depth: processDepth(process, trail, path),
    completion: processCompletion(c),
  });
  const shownNodes: GraphNode[] = [
    ...(fresh
      ? nodes.map((n) => (fresh.ids.includes(n.id) ? { ...n, className: "is-new-step" } : n))
      : nodes),
    ...(describe
      ? [
          {
            id: "describe-step",
            type: "describe" as const,
            position: describe.position,
            measured: measurements["describe-step"],
            draggable: false,
            selectable: false,
            zIndex: 20,
            data: {
              kind: "action" as const,
              title: "",
              subtitle: "",
              open: () => {},
              describe: {
                text: describe.text,
                phase: describe.phase,
                error: describe.error,
                ai,
                onText: (text: string) =>
                  setDescribe((d) => (d ? { ...d, text, phase: d.phase === "error" ? "typing" : d.phase } : d)),
                onSubmit: () => void askForStep(),
                onCancel: cancelDescribing,
                onPlaceEmpty: placeUnfinished,
                onFolderChanged: carryOn,
              },
            },
          },
        ]
      : []),
    ...(fresh && freshFirst
      ? [
          {
            id: "new-step-bar",
            type: "newbar" as const,
            measured: measurements["new-step-bar"],
            position: {
              x: freshFirst.position.x,
              y: freshFirst.position.y + (measurements[freshFirst.id]?.height ?? 150) + 14,
            },
            draggable: false,
            selectable: false,
            zIndex: 20,
            data: {
              kind: "action" as const,
              title: "",
              subtitle: "",
              open: () => {},
              bar: {
                states: fresh.states,
                onKeep: () => setFresh(null),
                onUndo: () => {
                  update(fresh.before);
                  setFresh(null);
                },
                onReword: () => {
                  update(fresh.before);
                  setFresh(null);
                  setDescribe({
                    position: fresh.position,
                    edge: fresh.edge,
                    text: fresh.text,
                    phase: "typing",
                  });
                },
              },
            },
          },
        ]
      : []),
  ];
  return (
    <ReferenceContext.Provider
      value={{ source: process.source, enabled: true }}
    >
      <div className="process-map-workspace">
        {(error || stale || storageError) && (
          <div className="process-map-alert" role="alert">
            {error ||
              (stale
                ? "The source has changed. Discard this draft to load the current process before saving."
                : "Draft storage is unavailable. Save before leaving this page.")}
          </div>
        )}
        <div
          className={`process-map-stage${placing ? " is-placing" : ""}`}
          ref={stage}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }}
          onDrop={(e) => {
            e.preventDefault();
            const kind = e.dataTransfer.getData(
              "application/workmap-element",
            ) as ElementKind;
            if (kind in labels && flow.current)
              add(
                kind,
                snapPoint(
                  flow.current.screenToFlowPosition({
                    x: e.clientX,
                    y: e.clientY,
                  }),
                ),
              );
          }}
        >
          <ReactFlow<GraphNode, Edge>
            key={c.id}
            {...magic}
            nodes={magicNodes(shownNodes, (node) =>
              processNodeChange(process.id, c, node.id),
            )}
            edges={edges}
            onPaneClick={(event) => {
              if (fresh) setFresh(null);
              if (!placing || !flow.current) return;
              startDescribing(
                snapPoint(
                  flow.current.screenToFlowPosition({
                    x: event.clientX - 40,
                    y: event.clientY - 40,
                  }),
                ),
                null,
              );
            }}
            nodeTypes={nodeTypes}
            edgeTypes={veroniEdgeTypes}
            onInit={(instance) => {
              flow.current = instance;
              // Opened straight onto Details: centre once the map has laid out.
              if (peekRef.current)
                window.setTimeout(() => {
                  centreInPeek(0);
                  beforePeek.current = null;
                }, 60);
            }}
            onNodesChange={changeNodes}
            // A chip's menu stays put under its chip, so moving the map closes it.
            onMoveStart={() => setCardMenu(null)}
            onNodeDragStart={(_, node) => {
              motion.start(node.id);
              dragStart.current = model;
            }}
            onNodeDragStop={() => {
              const before = dragStart.current;
              if (before) setHistory((h) => [...h.slice(-29), before]);
              dragStart.current = null;
              motion.end();
              savePlaces(new Map(dragMoves.current));
              dragMoves.current.clear();
            }}
            onNodeClick={(_, node) => {
              setError("");
              // A process card opens that process; its settings stay one
              // button away on the card.
              if (
                (node.data.kind === "reference" ||
                  node.data.kind === "subprocess") &&
                node.data.enter
              )
                node.data.enter();
              else node.data.open();
            }}
            onNodeDoubleClick={(_, node) => node.data.enter?.()}
            connectionMode={ConnectionMode.Loose}
            onConnect={viewOnly ? undefined : connect}
            onConnectEnd={(event, state) => {
              // An answer dropped anywhere on a card (not only on its
              // connection points) leads to that card.
              const handle = state.fromHandle?.id ?? "";
              if (state.isValid || !handle.startsWith("answer:") || !state.fromNode) return;
              const point = "changedTouches" in event ? event.changedTouches[0] : event;
              const target = document
                .elementFromPoint(point.clientX, point.clientY)
                ?.closest(".react-flow__node")
                ?.getAttribute("data-id");
              if (target && target !== state.fromNode.id)
                connect({
                  source: state.fromNode.id,
                  sourceHandle: handle,
                  target,
                  targetHandle: null,
                });
            }}
            onEdgeClick={(event, edge) => {
              if (placing) {
                const middle = edgeMiddle(edge.source, edge.target);
                startDescribing(
                  middle ??
                    snapPoint(
                      flow.current!.screenToFlowPosition({
                        x: event.clientX - 184,
                        y: event.clientY - 60,
                      }),
                    ),
                  edge.id,
                );
                return;
              }
              const start = (c.starts ?? []).find(
                (s) => edge.id === `entry:${s.id}`,
              );
              if (start) {
                setSelection({
                  kind: "start",
                  original: start.id,
                  value: { ...start },
                });
                return;
              }
              const handoff = (c.handoffs ?? []).find(
                (h) => edge.id === `handoff:${h.id}`,
              );
              if (handoff) {
                setSelection({
                  kind: "handoff",
                  original: handoff.id,
                  value: { ...handoff },
                });
                return;
              }
              const t = c.transitions.find(
                (item) =>
                  edge.id === `${item.id}:in` ||
                  edge.id === `${item.id}:out` ||
                  edge.id === `${item.id}:back`,
              );
              if (t)
                setSelection({
                  kind: "transition",
                  original: t.id,
                  value: { ...t },
                });
            }}
            fitView={!cameras[c.id]}
            defaultViewport={cameras[c.id]}
            fitViewOptions={
              // The company's map opens readable, on its first two processes,
              // rather than fitting every process in at a size too small
              // to read. Zoom out to see them all.
              process.process_role === "company-root" &&
              !c.parent &&
              (c.references?.length ?? 0) > 2
                ? {
                    nodes: c.references!.slice(0, 2).map((r) => ({
                      id: rid(r.id),
                    })),
                    padding: 0.3,
                    minZoom: 0.6,
                    maxZoom: 0.9,
                  }
                : fitOptions
            }
            minZoom={0.15}
            maxZoom={2.4}
            snapToGrid
            snapGrid={[32, 32]}
            deleteKeyCode={null}
            nodesDraggable={!saving && !viewOnly}
            nodesConnectable={!saving && !viewOnly}
            edgesReconnectable={false}
            className="veroni-canvas"
            aria-label={`${c.title} process map`}
          >
            <VeroniGrid />
            <Controls showInteractive={false} fitViewOptions={fitOptions} />
          </ReactFlow>
          {cardMenu && (
            <CardMenu
              key={`${cardMenu.stepId}:${cardMenu.field}`}
              open={cardMenu}
              container={c}
              code={codes.get(tid(cardMenu.stepId))}
              onChange={(transitions, states) => patch(states ? { transitions, states } : { transitions })}
              onFolderChanged={carryOn}
              onOpenWindow={() => {
                const t = c.transitions.find((x) => x.id === cardMenu.stepId);
                if (t) setSelection({ kind: "transition", original: t.id, value: { ...t } });
              }}
              onClose={() => setCardMenu(null)}
            />
          )}
          {!nodes.length && viewOnly && (
            <div className="process-map-empty">
              <Workflow size={28} />
              <h2>
                <ReferenceText text={c.title} />
              </h2>
              <p>This Workmap has no steps yet.</p>
            </div>
          )}
          {!nodes.length && !viewOnly && (
            <div className="process-map-empty">
              <Workflow size={28} />
              <h2>
                <ReferenceText
                  text={c.parent ? c.title : "Build your process"}
                />
              </h2>
              <p>
                Add a state, action, automation or subprocess.
                <br />
                Drag elements to arrange them. Connect the handles to define the
                flow.
              </p>
              <Button variant="outline" onClick={() => setChooser(true)}>
                <Plus size={14} />
                Add your first element
              </Button>
            </div>
          )}
          {/* Top right: how cards look, then where the workspace lives and
              Share. Undo is Cmd/Ctrl+Z; adding is the rail on the left. */}
          <div className="process-map-toolbar nodrag nopan">
            <div className="process-map-tools">
              <DisplayMenu display={display} onChange={setDisplay} />
            </div>
            {chrome?.actions}
          </div>
          {chrome?.center && (
            <div className="process-map-center nodrag nopan">
              {chrome.center}
            </div>
          )}
          {chrome?.corner && (
            <div className="process-map-corner nodrag nopan">
              {chrome.corner}
            </div>
          )}
          {/* Everything you can add, as icons down the left. Hover for what
              each one is. */}
          <div
            className="process-element-rail nodrag nopan"
            role="toolbar"
            aria-label="Add to this map"
            aria-orientation="vertical"
          >
            {!embedded && (
              <>
                <button
                  type="button"
                  className="describe-rail-button"
                  disabled={saving}
                  aria-pressed={placing}
                  aria-label="Add a step: click the map or a line, then describe it"
                  onClick={() => {
                    setPlacing((p) => !p);
                    cancelDescribing();
                    setFresh(null);
                  }}
                >
                  <span className="element-tile" aria-hidden="true">
                    <Plus />
                  </span>
                  <span className="process-element-rail-tip" aria-hidden="true">
                    <strong>Add a step</strong>
                    Click the map or a line, then describe it
                  </span>
                </button>
                <span className="process-element-rail-divider" aria-hidden="true" />
              </>
            )}
            {ADDABLE_TYPES.map((t) => (
              <button
                key={t.kind}
                type="button"
                disabled={saving}
                aria-label={`Add ${t.title.toLowerCase()}: ${t.help}`}
                onClick={() => add(t.kind)}
              >
                <span className="element-tile" data-tone={t.tone} aria-hidden="true">
                  <t.icon />
                </span>
                <span className="process-element-rail-tip" aria-hidden="true">
                  <strong>{t.title}</strong>
                  {t.help}
                </span>
              </button>
            ))}
          </div>
          {placing && (
            <div className="describe-placing-hint" role="status">
              Click where the step goes, or on a line to put it between two steps
              <kbd>Esc</kbd>
            </div>
          )}
          {/* Always shown: where this map sits, from its top-level process
              (the main map is named after the business) down to the
              subprocess on screen. */}
          <div className="process-map-topleft nodrag nopan">
            {chrome?.leading}
            <nav
              aria-label="Process path"
              className="process-map-path process-map-caption"
            >
              {trail.map((id, i) => {
                const ancestor = brain.processes.find((p) => p.id === id);
                return (
                  <span key={`process:${id}`}>
                    {i > 0 && <ChevronRight size={12} aria-hidden="true" />}
                    <a href={processHref(id, trail.slice(0, i))}>
                      {ancestor?.process_role === "company-root" ? (
                        companyName
                      ) : (
                        <ReferenceText
                          text={ancestor?.title ?? ""}
                          links={false}
                        />
                      )}
                    </a>
                  </span>
                );
              })}
              {model.containers.filter((item) => !item.parent).length > 1 && (
                <select
                  aria-label="Root process"
                  value={path[0]?.id}
                  onChange={(e) => enter(e.target.value)}
                >
                  {model.containers
                    .filter((item) => !item.parent)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {referenceText(item.title)}
                      </option>
                    ))}
                </select>
              )}
              {path.map((item, i) => (
                <span key={item.id}>
                  {(trail.length > 0 || i > 0) && (
                    <ChevronRight size={12} aria-hidden="true" />
                  )}
                  <button
                    onClick={() => enter(item.id)}
                    aria-current={item.id === c.id ? "location" : undefined}
                  >
                    {i === 0 && process.process_role === "company-root" ? (
                      companyName
                    ) : (
                      <ReferenceText
                        text={i === 0 ? process.title : item.title}
                        links={false}
                      />
                    )}
                  </button>
                </span>
              ))}
            </nav>
          </div>
          {/* A Workmap other Workmaps point at: where, with links back. */}
          {!embedded && path.length <= 1 && placesUsed.length > 0 && (
            <div className="process-map-used-in nodrag nopan">
              <span>Used in</span>
              {placesUsed.map((place) => (
                <a key={`${place.process}/${place.container ?? ""}`} href={place.href}>
                  {place.container && (
                    <span className="process-map-used-in-map">
                      <ReferenceText text={place.map} links={false} /> ›{" "}
                    </span>
                  )}
                  <ReferenceText text={place.title} links={false} />
                  <ArrowUpRight size={12} aria-hidden="true" />
                </a>
              ))}
              {placesUsed.length > 1 && (
                <small>
                  {placesUsed.length === 2
                    ? "Changes here show in both."
                    : `Changes here show in all ${placesUsed.length}.`}
                </small>
              )}
            </div>
          )}
          {(dirty || stale) && !embedded && (
            <SaveBar
              placement="canvas"
              message={
                stale
                  ? "This map changed on disk"
                  : create
                    ? "This map isn't saved yet"
                    : "Unsaved changes to this map"
              }
              detail={
                stale
                  ? "Discard your draft to load the latest version."
                  : create
                    ? "Save it to keep how your workflows are laid out."
                    : "Save to write them to the workflow's file."
              }
              error={error}
              saveLabel={create ? "Save map" : "Save changes"}
              saving={saving}
              disabled={stale}
              onSave={() => void save()}
              onDiscard={create ? undefined : discard}
            />
          )}
        </div>
        {processChoice && (
          <ProcessStartWindow
            canGuide={!create && !dirty}
            onScratch={() => {
              setSelection({
                kind: "container",
                value: { ...blankContainer("", c.id), position: processChoice },
              });
              setProcessChoice(null);
            }}
            onGuide={() => {
              const at = processChoice;
              setProcessChoice(null);
              window.location.hash = `/processes/new?${new URLSearchParams({
                into: process.id,
                in: c.id,
                x: String(Math.round(at.x)),
                y: String(Math.round(at.y)),
              })}`;
            }}
            onClose={() => setProcessChoice(null)}
          />
        )}
        {chooser && (
          <ChooserWindow
            processTitle={referenceText(c.title)}
            onChoose={(kind) => add(kind)}
            onClose={() => setChooser(false)}
          />
        )}
        {selection && info && (
          <ElementWindow
            tone={info.tone}
            icon={info.icon}
            title={info.title}
            help={info.help}
            {...(selection.kind === "decision"
              ? {
                  size: "focus" as const,
                  eyebrow: `Decision · ${referenceText(process.title)}`,
                  heading: (
                    <div className="step-window-name">
                      <input
                        className="decision-question-input"
                        aria-label="Question"
                        required
                        placeholder="Is it a local service business?"
                        value={selection.value.question}
                        onChange={(e) =>
                          setSelection({
                            ...selection,
                            value: { ...selection.value, question: e.target.value },
                          })
                        }
                      />
                    </div>
                  ),
                }
              : {})}
            {...(selection.kind === "transition"
              ? {
                  size: "focus" as const,
                  eyebrow: selection.value.review
                    ? `Review · after ${referenceText(c.transitions.find((x) => x.id === selection.value.after)?.title ?? "an action")}`
                    : `Action · ${referenceText(process.title)}`,
                  heading: (
                    <div className="step-window-name">
                      <EntityNameInput
                        value={selection.value.title}
                        mentions={selection.value.mentions}
                        onChange={(title, mentions) =>
                          setSelection({
                            ...selection,
                            value: { ...selection.value, title, mentions },
                          })
                        }
                      />
                    </div>
                  ),
                }
              : {})}
            {...(actionLayout ? { size: "action" as const, bare: true } : {})}
            drawer={selection.kind === "transition" || selection.kind === "decision"}
            onClose={() => {
              setSelection(null);
              setError("");
            }}
          >
            <form onSubmit={apply} className="editor-form">
              <fieldset className="editor-fields" disabled={saving}>
                {selection.kind === "start" && (
                  <StartEditor
                    value={selection.value}
                    onChange={(value) => setSelection({ ...selection, value })}
                    processId={process.id}
                    targets={nodes
                      .filter((n) => n.data.kind !== "start")
                      .map((n) => ({ id: n.id, title: n.data.title }))}
                  />
                )}
                {selection.kind === "state" && (
                  <>
                    <WindowField label="Name">
                      <ReferenceInput
                        label="Name"
                        required
                        placeholder="e.g. Approved"
                        value={selection.value.label}
                        onChange={(label) =>
                          setSelection({
                            ...selection,
                            value: { ...selection.value, label },
                          })
                        }
                      />
                    </WindowField>
                    <WindowField
                      label="Status it sets"
                      hint={
                        c.object
                          ? `The value saved on the ${resolveName(c.object)} record when the work reaches this state.`
                          : "The value saved on the record when the work reaches this state."
                      }
                    >
                      {stateProperty?.type === "enum" ? (
                        <ChoiceSelect
                          label="Status it sets"
                          value={selection.value.value}
                          onChange={(value) =>
                            setSelection({
                              ...selection,
                              value: { ...selection.value, value },
                            })
                          }
                          options={(stateProperty.options ?? [])
                            .filter(
                              (v) =>
                                v === selection.original ||
                                !c.states.some((s) => s.value === v),
                            )
                            .map((v) => ({
                              value: v,
                              label: v,
                              icon: <span className="choice-state-dot" />,
                            }))}
                        />
                      ) : (
                        <input
                          aria-label="Status it sets"
                          required
                          placeholder="e.g. approved"
                          value={selection.value.value}
                          onChange={(e) =>
                            setSelection({
                              ...selection,
                              value: {
                                ...selection.value,
                                value: e.target.value,
                              },
                            })
                          }
                        />
                      )}
                    </WindowField>
                    <WindowField label="Where it sits">
                      <Segmented
                        label="Where it sits"
                        value={
                          selection.value.initial
                            ? "first"
                            : selection.value.terminal
                              ? selection.value.stopped
                                ? "stopped"
                                : "finished"
                              : "between"
                        }
                        options={[
                          ["first", "First state"],
                          ["between", "In between"],
                          ["finished", "End · Done"],
                          ["stopped", "End · Stopped"],
                        ]}
                        onChange={(place) => {
                          const value = {
                            ...selection.value,
                            initial: place === "first",
                            terminal: place === "finished" || place === "stopped",
                          };
                          // Stopped: the work ended without the result.
                          if (place === "stopped") value.stopped = true;
                          else delete value.stopped;
                          setSelection({ ...selection, value });
                        }}
                      />
                    </WindowField>
                    {selection.original && (
                      <p className="window-field-hint">
                        Removing this state disconnects its actions but keeps
                        them on the map.
                      </p>
                    )}
                  </>
                )}
                {selection.kind === "transition" && actionLayout && (
                  <ActionWindow
                    processId={process.id}
                    container={c}
                    value={selection.value}
                    onChange={(value) => setSelection({ ...selection, value })}
                    code={stepCode(selection.value.id)}
                    review={reviewOf(c.transitions, selection.value.id)}
                    reviewCode={stepCode(reviewOf(c.transitions, selection.value.id)?.id)}
                    reviewer={reviewerOf(selection)}
                    onReviewer={(reviewer) => setSelection({ ...selection, reviewer })}
                    onMapChange={patch}
                    onFolderChanged={carryOn}
                    onOpenReview={
                      selection.reviewer === null ? undefined : () => openReview(selection)
                    }
                    onClose={() => {
                      setSelection(null);
                      setError("");
                    }}
                    more={arrowFields(selection)}
                  />
                )}
                {selection.kind === "transition" && !actionLayout && (
                  <div className="focus-layout">
                    {display.checklist &&
                      selection.value.trigger !== "external" && (
                        <StepChecklist
                          step={selection.value}
                          onJump={jumpToField}
                        />
                      )}
                    {!selection.value.review &&
                      selection.value.trigger !== "external" && (
                        <DescribeField
                          processId={process.id}
                          containerId={c.id}
                          value={selection.value}
                          onChange={(value) =>
                            setSelection({ ...selection, value })
                          }
                        />
                      )}
                      {selection.value.trigger === "external" ? (
                        <section className="step-section">
                          <div className="step-section-heading">
                            <h3>How it's done</h3>
                            <p>
                              It changes in another tool. Workmap notes it; no
                              one does it here.
                            </p>
                          </div>
                          <WindowField label="Which tool">
                            <ToolPicker
                              value={selection.value.tools}
                              onChange={(tools) => {
                                const value: LifecycleTransition = {
                                  ...selection.value,
                                  tools,
                                };
                                if (!tools.length) delete value.tools;
                                setSelection({ ...selection, value });
                              }}
                            />
                          </WindowField>
                        </section>
                      ) : (
                        <>
                          <StepWhoFields
                            value={selection.value}
                            onChange={(value) =>
                              setSelection({ ...selection, value })
                            }
                          />
                          {selection.value.review ? (
                            <ReviewFields
                              value={selection.value}
                              onChange={(value) =>
                                setSelection({ ...selection, value })
                              }
                            />
                          ) : (
                            <NeedsReviewField
                              title={selection.value.title}
                              reviewer={(() => {
                                if (selection.reviewer !== undefined)
                                  return selection.reviewer;
                                const existing = selection.original
                                  ? reviewOf(c.transitions, selection.original)
                                  : undefined;
                                if (existing) return existing.by ?? "";
                                return selection.value.approval ?? null;
                              })()}
                              onChange={(reviewer) =>
                                setSelection({ ...selection, reviewer })
                              }
                            />
                          )}
                        </>
                      )}
                      <details
                        className="window-more step-advanced"
                        open={
                          !!(
                            selection.value.notes ||
                            selection.value.trigger === "external"
                          ) || undefined
                        }
                      >
                        <summary>Advanced</summary>
                        <div>
                      {selection.value.review ? null : (
                      <StatusChange
                        from={selection.value.from}
                        to={selection.value.to}
                        states={c.states}
                        record={
                          brain.objects.find((o) => o.id === c.object)?.name
                        }
                        onChange={(field, state) =>
                          setSelection({
                            ...selection,
                            value: { ...selection.value, [field]: state },
                          })
                        }
                      />
                      )}
                      <StepOwnerFields
                        value={selection.value}
                        onChange={(value) =>
                          setSelection({ ...selection, value })
                        }
                      />

                          {selection.value.trigger !== "automatic" && (
                            <WindowField label="Where it happens">
                              <Segmented
                                label="Where it happens"
                                value={selection.value.trigger}
                                options={[
                                  ["manual", "Someone does it here"],
                                  ["external", "It changes in another tool"],
                                ]}
                                onChange={(trigger) =>
                                  setSelection({
                                    ...selection,
                                    value: {
                                      ...selection.value,
                                      trigger,
                                      ...(trigger === "external"
                                        ? { action: null }
                                        : {}),
                                    },
                                  })
                                }
                              />
                            </WindowField>
                          )}
                          {arrowFields(selection)}
                        </div>
                      </details>
                  </div>
                )}
                {selection.kind === "reference" && (
                  <>
                    <WorkflowChooser
                      value={selection.value.process}
                      processId={process.id}
                      onChange={(id) =>
                        setSelection({
                          ...selection,
                          value: { ...selection.value, process: id },
                        })
                      }
                    />
                    <p className="window-field-hint">
                      This places the original workflow here. Edits show
                      everywhere it appears, and removing it from this map
                      doesn't delete it.
                    </p>
                    {selection.original && selection.value.process && (
                      <div className="window-chips">
                        <button
                          type="button"
                          className="window-chip-add"
                          onClick={() =>
                            openReferenced(selection.value.process)
                          }
                        >
                          Open workflow
                        </button>
                        <EditorButton
                          kind="process"
                          id={selection.value.process}
                          label="Edit workflow and area"
                        />
                      </div>
                    )}
                  </>
                )}
                {selection.kind === "decision" && (
                  <div className="focus-layout">
                    <DecisionAnswers
                      labels={selection.value.answers ?? []}
                      steps={selection.answers}
                      onChange={(answers, steps) =>
                        setSelection({
                          ...selection,
                          value: { ...selection.value, answers },
                          answers: steps,
                        })
                      }
                    />
                    <DecisionWhoFields
                      processId={process.id}
                      containerId={c.id}
                      value={selection.value}
                      onChange={(value) => setSelection({ ...selection, value })}
                    />
                  </div>
                )}
                {selection.kind === "handoff" && (
                  <>
                    <WindowField label="Name">
                      <ReferenceInput
                        label="Handoff name"
                        required
                        value={selection.value.title}
                        onChange={(title) =>
                          setSelection({
                            ...selection,
                            value: { ...selection.value, title },
                          })
                        }
                      />
                    </WindowField>
                    <WindowField label="Kind of link">
                      <Segmented
                        label="Kind of link"
                        value={selection.value.kind}
                        options={[
                          ["handoff", "Handoff"],
                          ["feedback", "Feedback"],
                          ["information", "Information"],
                        ]}
                        onChange={(kind) =>
                          setSelection({
                            ...selection,
                            value: { ...selection.value, kind },
                          })
                        }
                      />
                    </WindowField>
                    <WindowField label="What's passed over" optional>
                      <ChoiceSelect
                        label="What's passed over"
                        value={selection.value.object ?? ""}
                        onChange={(object) =>
                          setSelection({
                            ...selection,
                            value: {
                              ...selection.value,
                              object: object || null,
                            },
                          })
                        }
                        options={[
                          { value: "", label: "Not linked" },
                          ...brain.objects.map((o) => ({
                            value: o.id,
                            label: o.name,
                            icon: <Box />,
                          })),
                        ]}
                      />
                    </WindowField>
                    <WindowField
                      label="Notes"
                      optional
                      hint="A handoff shows how workflows relate. It doesn't start one automatically."
                    >
                      <ReferenceInput
                        label="Notes"
                        multiline
                        value={selection.value.notes}
                        onChange={(notes) =>
                          setSelection({
                            ...selection,
                            value: { ...selection.value, notes },
                          })
                        }
                      />
                    </WindowField>
                  </>
                )}
                {selection.kind === "container" && (
                  <>
                    <WindowField label="Name">
                      <ReferenceInput
                        label="Process name"
                        required
                        placeholder="e.g. Pack and ship"
                        value={selection.value.title}
                        onChange={(title) =>
                          setSelection({
                            ...selection,
                            value: { ...selection.value, title },
                          })
                        }
                      />
                    </WindowField>
                    <div className="window-pair">
                      <WindowField label="Record it follows" optional>
                        <ChoiceSelect
                          label="Record it follows"
                          value={selection.value.object ?? ""}
                          onChange={(object) =>
                            setSelection({
                              ...selection,
                              value: {
                                ...selection.value,
                                object: object || null,
                                state_property: null,
                              },
                            })
                          }
                          options={[
                            { value: "", label: "Not linked yet" },
                            ...brain.objects.map((o) => ({
                              value: o.id,
                              label: o.name,
                              icon: <Box />,
                            })),
                          ]}
                        />
                      </WindowField>
                      <WindowField label="Status field" optional>
                        <ChoiceSelect
                          label="Status field"
                          disabled={!selection.value.object}
                          value={selection.value.state_property ?? ""}
                          onChange={(state_property) =>
                            setSelection({
                              ...selection,
                              value: {
                                ...selection.value,
                                state_property: state_property || null,
                              },
                            })
                          }
                          options={[
                            { value: "", label: "Not linked yet" },
                            ...(brain.objects
                              .find((o) => o.id === selection.value.object)
                              ?.properties.filter((p) =>
                                ["text", "enum"].includes(p.type),
                              )
                              .map((p) => ({
                                value: p.id,
                                label: p.name ?? p.id,
                                icon: <ListChecks />,
                              })) ?? []),
                          ]}
                        />
                      </WindowField>
                    </div>
                    <WindowField label="Notes" optional>
                      <ReferenceInput
                        label="Notes"
                        multiline
                        value={selection.value.notes}
                        onChange={(notes) =>
                          setSelection({
                            ...selection,
                            value: { ...selection.value, notes },
                          })
                        }
                      />
                    </WindowField>
                    {selection.original && selection.original !== c.id && (
                      <>
                        <div className="window-chips">
                          <button
                            type="button"
                            className="window-chip-add"
                            onClick={() => enter(selection.original!)}
                          >
                            Open subprocess
                          </button>
                        </div>
                        <p className="window-field-hint">
                          Removing it also removes the processes inside it. Undo
                          brings them back before you save.
                        </p>
                      </>
                    )}
                  </>
                )}
              </fieldset>
              {error && (
                <p className="editor-error" role="alert">
                  {error}
                </p>
              )}
              <footer className="element-window-footer">
                {selection.original &&
                  !(
                    selection.kind === "container" &&
                    selection.original === c.id
                  ) && (
                    <button
                      type="button"
                      className="window-button window-button-quiet"
                      onClick={remove}
                    >
                      <Trash2 aria-hidden="true" />
                      {actionLayout ? "Remove step" : "Remove"}
                    </button>
                  )}
                {actionLayout && selection.kind === "transition" && (
                  <button
                    type="button"
                    className="window-button window-button-quiet aw-more-link"
                    title="It changes in another tool: Workmap notes it, nobody does it here"
                    onClick={() =>
                      setSelection({
                        ...selection,
                        value: { ...selection.value, trigger: "external", action: null },
                      })
                    }
                  >
                    More: happens in another tool
                  </button>
                )}
                <button
                  type="button"
                  className="window-button"
                  style={{ marginLeft: "auto" }}
                  onClick={() => {
                    setSelection(null);
                    setError("");
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="window-button window-button-primary"
                  disabled={saving}
                >
                  {selection.original ? "Save" : "Add to map"}
                </button>
              </footer>
            </form>
          </ElementWindow>
        )}
      </div>
    </ReferenceContext.Provider>
  );
}
