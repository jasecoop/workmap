import { logoSlug, ToolLogo } from "@/lib/tool-logo";
import { ReferenceContext } from "../references/reference-context";
import { ReferenceInput } from "../references/ReferenceInput";
import { ReferenceText } from "../references/ReferenceText";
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
  Bot,
  Check,
  User,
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
  InstructionsEditor,
  StatusChange,
  ToolPicker,
} from "./StepWindowParts";
import { StepFilePanel } from "./StepFilePanel";
import brain, { companyId, companyName, scopedKey } from "../../lib/brain";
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
import { StepCardRows, stepCardInfo, type StepCardInfo } from "./StepCard";
import { checklistOf, StepChecklist, type ChecklistItem } from "./StepChecklist";
import { useCardDisplay, type CardDisplay } from "./card-display";
import { DisplayMenu } from "./DisplayMenu";
import {
  addReview,
  isFinished,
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
      <div className="step-section-heading">
        <h3>Answers</h3>
        <p>Each answer has a dot on the map: drag it onto the step it leads to. Only one runs.</p>
      </div>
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
                <span className="decision-answer-open">Not connected: drag its dot on the map</span>
              )}
              <label>
                <input
                  type="radio"
                  name="decision-default"
                  disabled={!step}
                  checked={!!step?.default}
                  onChange={() =>
                    onChange(
                      labels,
                      steps.map((t) => ({ ...t, default: step ? t.id === step.id : t.default })),
                    )
                  }
                />
                Default
              </label>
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
      <button
        type="button"
        className="step-instruction-add"
        onClick={() => onChange([...labels, ""], steps)}
      >
        <Plus aria-hidden="true" />
        Add an answer
      </button>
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
type GraphNode = Node<GraphData, "element" | "decision" | "sticky">;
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
  subprocess: "Workmap",
  reference: "Existing Workmap",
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
function ElementNode({ data, selected }: NodeProps<GraphNode>) {
  const Icon = icons[data.kind];
  return (
    <div
      className={`process-map-element element-${data.kind} ${data.review ? "is-review" : data.who ? `who-${data.who}` : ""} ${data.finish ? "to-finish" : ""} ${selected ? "is-selected" : ""} ${data.tools?.length ? "has-tools" : ""} ${data.faded ? "is-faded" : ""} ${data.status?.approval ? "has-approval" : ""}`}
      style={
        data.group
          ? ({ "--process-group-color": data.group.color } as CSSProperties)
          : undefined
      }
      data-group-assigned={data.group ? "true" : undefined}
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
          <div className="process-card-heading">
            <span className="process-department-tag">
              {data.group?.name ?? "Unassigned"}
            </span>
            <span className="process-map-kind">
              <Icon size={13} />
              Workmap
            </span>
          </div>
        ) : data.kind === "action" ? (
          <span className="process-map-kind">
            <ArrowRight size={14} />
            {data.review ? (
              <UserCheck size={14} />
            ) : data.who === "ai" ? (
              <Bot size={14} />
            ) : data.who === "human" ? (
              <User size={14} />
            ) : null}
            {data.review ? "Review" : "Action"}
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
        ) : (
          <span className="process-map-kind">
            <Icon size={14} />
            {labels[data.kind]}
          </span>
        )}
        <div className="process-map-title nodrag nopan">
          <EntityName
            title={data.title}
            mentions={data.mentions}
            onEdit={
              data.kind === "reference" || data.kind === "subprocess"
                ? (data.enter ?? data.open)
                : data.open
            }
          />
        </div>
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
                Empty Workmap · open it to build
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
          <StepCardRows info={data.step} display={data.display} />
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
      <span className="process-decision-kind">
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <path d="M5 0.8 L9.2 5 L5 9.2 L0.8 5 Z" />
        </svg>
        Decision
      </span>
      <span className="process-decision-title">{data.title}</span>
      {data.subtitle && <small>{data.subtitle}</small>}
      {!!data.answers?.length && (
        <ul className="process-decision-answers">
          {data.answers.map((answer) => (
            <li key={answer}>
              <span>{answer}</span>
              {/* Drag from the dot onto the step (or state) it leads to. */}
              <Handle
                type="source"
                position={Position.Right}
                id={`answer:${answer}`}
                isConnectableEnd={false}
                className="process-decision-answer-port"
                title={`Drag “${answer}” to where it leads`}
              />
            </li>
          ))}
        </ul>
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
};
const fitOptions = { padding: 0.2, maxZoom: 1 };

export function ProcessLifecycle({
  process,
  onOpenStep,
  onFocusChange,
  create = false,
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
  const model = draft.model;
  const trail = processTrail();
  const openReferenced = (id: string) => {
    window.location.assign(processHref(id, [...trail, process.id]));
  };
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
  useEffect(() => {
    let failed = false;
    try {
      if (dirty) sessionStorage.setItem(key, JSON.stringify(draft));
      else sessionStorage.removeItem(key);
    } catch {
      failed = true;
    }
    const timer = window.setTimeout(() => setStorageError(failed), 0);
    return () => window.clearTimeout(timer);
  }, [draft, key, dirty]);
  useEffect(() => {
    function leave(event: BeforeUnloadEvent) {
      if (dirty) event.preventDefault();
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);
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
  function enter(id: string, returning = false) {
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
    else if (kind === "subprocess")
      setSelection({
        kind: "container",
        value: { ...blankContainer("", c.id), position },
      });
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
  const layout = graphLayout(c, model.containers);
  const nodes: GraphNode[] = [
    ...(c.starts ?? []).map((start): GraphNode => ({
      id: startId(start.id),
      type: "element",
      position: start.position ?? { x: -320, y: 0 },
      data: {
        kind: "start",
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
          finish:
            !display.checklist || t.trigger === "external" || isFinished(t)
              ? undefined
              : checklistOf(t),
          ready:
            display.checklist && t.trigger !== "external" && isFinished(t),
          step: stepCardInfo(t, c),
          display,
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
          subtitle:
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
        group: brain.groups.find((g) => g.id === process.group),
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
          title: d.question,
          subtitle: decider(d),
          answers: answersOf(d, c.transitions),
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
        ? 128
        : node.data.kind === "state"
          ? 128
          : 224,
    // Steps grow to fit their whole title and every tool; others are fixed.
    height: ["subprocess", "reference"].includes(node.data.kind)
      ? 192
      : node.data.kind === "decision"
        ? undefined
        : ["action", "automation"].includes(node.data.kind)
        ? undefined
        : 128,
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
      const ports: [string, string] = viaDecision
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
          : t.review && edge.id.endsWith(":out")
            ? "Approved"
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
        ...(why === "Approved"
          ? {
              label: why,
              labelStyle: { fontSize: 11, fontWeight: 600, fill: "#ffffff" },
              labelBgStyle: { fill: "#1b2735" },
              labelBgPadding: [8, 3] as [number, number],
              labelBgBorderRadius: 999,
            }
          : why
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
          sourceHandle: "bottom",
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
          label: "Changes needed",
          labelStyle: { fontSize: 11, fontWeight: 600, fill: "#9a3412" },
          labelBgStyle: { fill: "#fff1ea" },
          labelBgPadding: [6, 3] as [number, number],
          labelBgBorderRadius: 999,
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
        label: <ReferenceText text={h.title} links={false} />,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: "#181818",
          width: 12,
          height: 12,
        },
        style: { strokeDasharray: h.kind === "feedback" ? "5 4" : undefined },
        data: {
          plainLabel: referenceText(h.title),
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
    update(
      {
        ...model,
        containers: model.containers.map((item) => ({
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
      },
      false,
    );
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
  function apply(event: React.FormEvent) {
    event.preventDefault();
    if (!selection) return;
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
        return;
      }
      if (
        c.states.some(
          (item) => item.value === s.value && item.value !== selection.original,
        )
      ) {
        setError("This state value is already on the map.");
        return;
      }
      if (
        s.terminal &&
        c.transitions.some((t) => t.from === selection.original)
      ) {
        setError(
          "Remove outgoing connections before marking this a completion state.",
        );
        return;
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
        return;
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
        return;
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
            return;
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
        return;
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
        return;
      }
      if (!d.from?.trim()) delete d.from;
      if (!d.file?.trim()) {
        delete d.file;
        delete d.summary;
      }
      const labels = (d.answers ?? []).map((a) => a.trim()).filter(Boolean);
      if (new Set(labels).size !== labels.length) {
        setError("Give each answer a different name.");
        return;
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
        return;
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
        return;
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
    setDraft({ model: canonical, revision: brain.revision });
    setBaseline(canonical);
    setHistory([]);
    setSelection(null);
    setError("");
  }
  async function save() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/brain/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: companyId,
          revision: draft.revision,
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
            lifecycle: clean(model),
          },
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Could not save the process.");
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
          className="process-map-stage"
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
            nodes={nodes}
            edges={edges}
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
            onNodeDragStart={(_, node) => {
              motion.start(node.id);
              dragStart.current = model;
            }}
            onNodeDragStop={() => {
              const before = dragStart.current;
              if (before) setHistory((h) => [...h.slice(-29), before]);
              dragStart.current = null;
              motion.end();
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
            onConnect={connect}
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
            onEdgeClick={(_, edge) => {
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
            nodesDraggable={!saving}
            nodesConnectable={!saving}
            edgesReconnectable={false}
            className="veroni-canvas"
            aria-label={`${c.title} process map`}
          >
            <VeroniGrid />
            <Controls showInteractive={false} fitViewOptions={fitOptions} />
          </ReactFlow>
          {!nodes.length && (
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
          {(dirty || stale) && (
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
                  size: "step" as const,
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
                  size: "step" as const,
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
                              ? "finished"
                              : "between"
                        }
                        options={[
                          ["first", "First state"],
                          ["between", "In between"],
                          ["finished", "Finished"],
                        ]}
                        onChange={(place) =>
                          setSelection({
                            ...selection,
                            value: {
                              ...selection.value,
                              initial: place === "first",
                              terminal: place === "finished",
                            },
                          })
                        }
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
                {selection.kind === "transition" && (
                  <div className="step-layout">
                    <div className="step-main">
                      {display.checklist &&
                        selection.value.trigger !== "external" && (
                          <StepChecklist
                            step={selection.value}
                            onJump={jumpToField}
                          />
                        )}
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
                      <StepOwnerFields
                        value={selection.value}
                        onChange={(value) =>
                          setSelection({ ...selection, value })
                        }
                      />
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
                          <WindowField
                            label="Business action"
                            optional
                            hint="The action defined in Building blocks that records this change, like Record payment setting an invoice to Paid. It's a definition only; nothing runs."
                          >
                            <ChoiceSelect
                              label="Business action"
                              disabled={
                                selection.value.trigger === "external" ||
                                !c.state_property
                              }
                              value={selection.value.action ?? ""}
                              onChange={(action) =>
                                setSelection({
                                  ...selection,
                                  value: {
                                    ...selection.value,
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
                              value={selection.value.when ?? ""}
                              onChange={(e) => {
                                const next = { ...selection.value };
                                if (e.target.value) next.when = e.target.value;
                                else delete next.when;
                                setSelection({ ...selection, value: next });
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
                                  checked={!!selection.value[key]}
                                  onChange={(e) => {
                                    const next = { ...selection.value };
                                    if (e.target.checked) {
                                      next[key] = true;
                                      delete next[key === "default" ? "optional" : "default"];
                                    } else delete next[key];
                                    setSelection({ ...selection, value: next });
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
                              value={selection.value.file ?? ""}
                              onChange={(e) => {
                                const file = e.target.value.trim();
                                const next = { ...selection.value };
                                if (file) next.file = file;
                                else {
                                  delete next.file;
                                  delete next.summary;
                                }
                                setSelection({ ...selection, value: next });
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
                                value={selection.value.step ?? ""}
                                onChange={(step) =>
                                  setSelection({
                                    ...selection,
                                    value: {
                                      ...selection.value,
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
                              value={selection.value.notes}
                              onChange={(notes) =>
                                setSelection({
                                  ...selection,
                                  value: { ...selection.value, notes },
                                })
                              }
                            />
                          </WindowField>
                          {(selection.value.step || selection.value.action) && (
                            <div className="window-chips">
                              {selection.value.step && (
                                <button
                                  type="button"
                                  className="window-chip-add"
                                  onClick={() => {
                                    const step = selection.value.step!;
                                    setSelection(null);
                                    onOpenStep(step);
                                  }}
                                >
                                  Open instructions file
                                </button>
                              )}
                              {selection.value.action && (
                                <EditorButton
                                  kind="action"
                                  id={selection.value.action}
                                  label="Edit business action"
                                />
                              )}
                            </div>
                          )}
                        </div>
                      </details>
                    </div>
                    {selection.value.file ? (
                      <StepFilePanel
                        processId={process.id}
                        containerId={c.id}
                        transition={selection.value}
                      />
                    ) : (
                      <InstructionsEditor
                        value={selection.value.instructions}
                        onChange={(instructions) =>
                          setSelection({
                            ...selection,
                            value: { ...selection.value, instructions },
                          })
                        }
                      />
                    )}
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
                  <div className="step-layout">
                    <div className="step-main">
                      <section className="step-section">
                        <div className="step-section-heading">
                          <h3>Who answers it</h3>
                          <p>The agent can work the answer out, or stop and let a person choose.</p>
                        </div>
                        <Segmented
                          label="Who answers it"
                          value={selection.value.decided_by ?? "agent"}
                          options={[
                            ["agent", "The agent works it out"],
                            ["person", "A person chooses"],
                          ]}
                          onChange={(decided_by) =>
                            setSelection({
                              ...selection,
                              value: { ...selection.value, decided_by, who: null },
                            })
                          }
                        />
                        <div className="window-field-row">
                          <WindowField
                            label={selection.value.decided_by === "person" ? "Person" : "Agent"}
                            optional
                          >
                            <ChoiceSelect
                              label={selection.value.decided_by === "person" ? "Person" : "Agent"}
                              value={selection.value.who ?? ""}
                              onChange={(who) =>
                                setSelection({
                                  ...selection,
                                  value: { ...selection.value, who: who || null },
                                })
                              }
                              options={[
                                { value: "", label: "Not named" },
                                ...(selection.value.decided_by === "person"
                                  ? brain.people.map((p) => ({ value: p.id, label: p.title }))
                                  : brain.agents.map((a) => ({ value: a.id, label: a.title }))),
                              ]}
                            />
                          </WindowField>
                          <WindowField label="Worked out from" optional>
                            <input
                              aria-label="Worked out from"
                              placeholder="the fact sheet"
                              list="decision-from-options"
                              value={selection.value.from ?? ""}
                              onChange={(e) =>
                                setSelection({
                                  ...selection,
                                  value: { ...selection.value, from: e.target.value },
                                })
                              }
                            />
                            <datalist id="decision-from-options">
                              {Object.values(brain.stepFiles?.[process.id] ?? {})
                                .flatMap((f) => f.outputs.map((o) => o.name))
                                .filter((name, i, all) => all.indexOf(name) === i)
                                .map((name) => (
                                  <option key={name} value={name} />
                                ))}
                            </datalist>
                          </WindowField>
                        </div>
                      </section>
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
                      <WindowField
                        label="Instructions file"
                        optional
                        hint="Where the question comes from: a file in the folder, or one section with #Heading."
                      >
                        <input
                          aria-label="Instructions file"
                          placeholder="skills/my-skill/SKILL.md#Local service businesses"
                          value={selection.value.file ?? ""}
                          onChange={(e) =>
                            setSelection({
                              ...selection,
                              value: { ...selection.value, file: e.target.value.trim() || null },
                            })
                          }
                        />
                      </WindowField>
                    </div>
                    {selection.value.file ? (
                      <StepFilePanel
                        processId={process.id}
                        containerId={c.id}
                        transition={{
                          id: `decision:${selection.value.id}`,
                          title: selection.value.question,
                          file: selection.value.file,
                          summary: selection.value.summary,
                        }}
                      />
                    ) : (
                      <aside className="step-instructions decision-no-file">
                        <h3>Instructions</h3>
                        <p>
                          No file says where this question comes from yet. Add
                          its file on the left to show its summary, the file and
                          its inputs and outputs here.
                        </p>
                      </aside>
                    )}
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
                      Remove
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
