// The rows on a step's card (Paper: "Workmap · node codes & on-card
// editing", ⑧ Final set): In → Out as two boxes, then DONE BY (or RUNS ON),
// OWNER and TOOLS as icon + label + chip. Which rows show is each person's
// choice (card-display.ts). Rows that lead somewhere (Review, Approved,
// Changes) are drawn by the map, since they carry ports.
import {
  ArrowDown,
  Bot,
  LogIn,
  LogOut,
  MessageSquare,
  UserCheck,
  UserRound,
  Users,
  Wrench,
  Zap,
} from "lucide-react";
import { NodeRow, ObjectChip } from "./NodeParts";
import type { CardMenuField } from "./CardMenu";
import { stateLabel } from "./object-states";
import { AI_APPS, REVIEW_CHANNELS, whoOf, type Who } from "./step-model.mjs";
import type { ReactNode } from "react";
import brain from "@/lib/brain";
import { logoSlug, ToolLogo } from "@/lib/tool-logo";
import { isCountedStep, levelOf, type AutomationLevel } from "./automation.mjs";
import type { CardDisplay } from "./card-display";
import type { LifecycleTransition, ProcessContainer } from "./lifecycle-types";
import { initials } from "./StepStatus";

type Runner = { name: string; kind: "person" | "area" | "agent" | "system" };
export type StepCardInfo = {
  /** The map's object as the step finds it (its from-state), then any other
   * objects it reads. */
  input?: { id: string | null; object: string; state?: string };
  inputs: { id: string; name: string }[];
  output?: { id: string | null; object: string; state: string };
  /** Other objects it makes or changes, and the state it leaves each in. */
  outputs: { id: string; name: string; state?: string }[];
  tools: { id: string; title: string }[];
  level?: AutomationLevel;
  runner?: Runner;
  owner?: { name: string; kind: "person" | "department"; detail?: string };
  approval?: string;
  /** Human or AI, which colours the card and names DONE BY / RUNS ON. */
  who?: Who | null;
  /** A review, and its channel. */
  review?: boolean;
  via?: { channel: string; where?: string };
};

const person = (id?: string | null) =>
  id ? brain.people.find((p) => p.id === id) : undefined;
const agentName = (id?: string | null) =>
  id ? (brain.agents.find((a) => a.id === id)?.title ?? id) : undefined;
const toolTitle = (id: string) =>
  brain.tools.find((t) => t.id === id)?.title ?? id;

/** Who or what does the step: a person, an agent, or (automated without an
 * agent) the first tool it runs in. */
function runnerOf(step: LifecycleTransition, level: AutomationLevel): Runner | undefined {
  const agent = agentName(step.agent);
  if (level !== "manual" && agent) return { name: agent, kind: "agent" };
  if (level === "automated")
    return step.tools?.[0]
      ? { name: toolTitle(step.tools[0]), kind: "system" }
      : undefined;
  const p = person(step.by);
  return p ? { name: p.title, kind: "person" } : undefined;
}

function ownerOf(id?: string | null): StepCardInfo["owner"] {
  if (!id) return undefined;
  const p = person(id);
  if (p) return { name: p.title, kind: "person", detail: p.role || undefined };
  const g = brain.groups.find((x) => x.id === id);
  return { name: g?.name ?? id, kind: "department", detail: "Area" };
}

/** Who does it, by name, or undefined while nobody is chosen. */
export const doerName = (step: LifecycleTransition) =>
  doerOf(step, whoOf(step))?.name;

/** Who does it, by name: a person or area, or an agent, skill or AI app. */
function doerOf(step: LifecycleTransition, who: Who | null): Runner | undefined {
  if (who === "ai") {
    const agent = agentName(step.agent);
    if (agent) return { name: agent, kind: "agent" };
    if (step.ai)
      return {
        name: AI_APPS.includes(step.ai) ? step.ai : toolTitle(step.ai),
        kind: "agent",
      };
    return undefined;
  }
  const p = person(step.by);
  if (p) return { name: p.title, kind: "person" };
  const g = brain.groups.find((x) => x.id === step.by);
  return g ? { name: g.name, kind: "area" } : undefined;
}

export function stepCardInfo(
  step: LifecycleTransition,
  container: ProcessContainer,
): StepCardInfo {
  const level = isCountedStep(step) ? levelOf(step) : undefined;
  const who = isCountedStep(step) ? whoOf(step) : undefined;
  const r = step.review;
  const object = brain.objects.find((o) => o.id === container.object)?.name;
  const label = (value: string | null) =>
    container.states.find((s) => s.value === value)?.label;
  // An action with a review: the object moves on once the review approves.
  const review = container.transitions.find((t) => t.review && t.after === step.id);
  const to = label(step.to ?? review?.to ?? null);
  const from = label(step.from);
  return {
    input: object && from ? { id: container.object, object, state: from } : undefined,
    inputs: (step.inputs ?? [])
      .filter((id) => !(from && id === container.object))
      .map((id) => ({
        id,
        name: brain.objects.find((o) => o.id === id)?.name ?? id,
      })),
    output: object && to ? { id: container.object, object, state: to } : undefined,
    outputs: (step.outputs ?? []).map((o) => ({
      id: o.object,
      name: brain.objects.find((x) => x.id === o.object)?.name ?? o.object,
      state: stateLabel(o.object, o.state),
    })),
    tools: (step.tools ?? []).map((id) => ({ id, title: toolTitle(id) })),
    level,
    who,
    runner: who ? doerOf(step, who) : level ? runnerOf(step, level) : undefined,
    review: !!r,
    via: r?.via
      ? {
          channel: REVIEW_CHANNELS.find(([v]) => v === r.via)?.[1] ?? r.via,
          where: r.where?.trim() || undefined,
        }
      : undefined,
    owner: ownerOf(step.owner),
    approval: person(step.approval)?.title ?? step.approval ?? undefined,
  };
}

const MAX_TOOLS = 3;

/** The person, area, agent or app, as a chip. */
function Doer({ runner }: { runner?: Runner }) {
  if (!runner) return <span className="node-row-muted">Not chosen</span>;
  return (
    <span className="node-chip">
      {runner.kind === "person" ? (
        <span className="node-avatar">{initials(runner.name)}</span>
      ) : runner.kind === "area" ? (
        <Users aria-hidden="true" />
      ) : runner.kind === "system" ? (
        <Zap aria-hidden="true" />
      ) : (
        <Bot aria-hidden="true" />
      )}
      {runner.name}
    </span>
  );
}

export type CardEdit = (field: CardMenuField, target: HTMLElement) => void;

/** A chip that opens its menu on the card. */
function EditChip({
  field,
  edit,
  className = "node-chip",
  children,
}: {
  field: CardMenuField;
  edit?: CardEdit;
  className?: string;
  children: ReactNode;
}) {
  if (!edit) return <span className={className}>{children}</span>;
  return (
    <button
      type="button"
      className={`${className} node-edit nodrag nopan`}
      onClick={(e) => {
        e.stopPropagation();
        edit(field, e.currentTarget);
      }}
    >
      {children}
    </button>
  );
}

/** In and Out as rows (Paper: "Workmap · node codes & on-card editing",
 * ⑨): the map's object with the state it starts from, anything else the
 * step reads, a down arrow, then the object with the state it leaves it
 * in. The state is a pill inside the object's chip, as in the step window. */
function Flow({ info, edit }: { info: StepCardInfo; edit?: CardEdit }) {
  return (
    <div className="node-rows node-flow-rows">
      <NodeRow icon={LogIn} label="In">
        <EditChip field="in" edit={edit} className="node-flow-side">
          {info.input && (
            <ObjectChip id={info.input.id} name={info.input.object} state={info.input.state} />
          )}
          {info.inputs.map((o) => (
            <ObjectChip key={o.id} id={o.id} name={o.name} />
          ))}
          {!info.input && !info.inputs.length && (
            <span className="node-chip node-chip-empty">Add…</span>
          )}
        </EditChip>
      </NodeRow>
      <div className="node-flow-down" aria-hidden="true">
        <ArrowDown />
      </div>
      <NodeRow icon={LogOut} label="Out">
        <EditChip field="out" edit={edit} className="node-flow-side">
          {info.output ? (
            <ObjectChip
              id={info.output.id}
              name={info.output.object}
              state={info.output.state}
              moved
              menu={!!edit}
            />
          ) : (
            !info.outputs.length && (
              <span className="node-chip node-chip-empty">Choose…</span>
            )
          )}
          {info.outputs.map((o) => (
            <ObjectChip key={o.id} id={o.id} name={o.name} state={o.state} moved menu={!!edit} />
          ))}
        </EditChip>
      </NodeRow>
    </div>
  );
}

export function StepCardRows({
  info,
  display,
  edit,
}: {
  info: StepCardInfo;
  display: CardDisplay;
  /** Opens a chip's menu on the card. */
  edit?: CardEdit;
}) {
  const rows: ReactNode[] = [];
  if (info.via)
    rows.push(
      <NodeRow key="via" icon={MessageSquare} label="Asked in">
        <span className="node-chip">
          {info.via.channel}
          {info.via.where && ` · ${info.via.where}`}
        </span>
      </NodeRow>,
    );
  if (display.doneBy && (info.who || info.level)) {
    const ai = info.who ? info.who === "ai" : info.level !== "manual";
    rows.push(
      <NodeRow
        key="by"
        icon={ai ? Bot : UserCheck}
        label={info.review ? "Reviewer" : ai ? "Runs on" : "Done by"}
      >
        <EditChip field="doer" edit={edit} className="node-chip-button">
          <Doer runner={info.runner} />
        </EditChip>
      </NodeRow>,
    );
  }
  if (display.owner && !info.owner && edit)
    rows.push(
      <NodeRow key="owner" icon={UserRound} label="Owner">
        <EditChip field="owner" edit={edit} className="node-chip node-chip-empty">
          Choose…
        </EditChip>
      </NodeRow>,
    );
  if (display.owner && info.owner)
    rows.push(
      <NodeRow key="owner" icon={UserRound} label="Owner">
        <EditChip field="owner" edit={edit}>
          {info.owner.kind === "person" ? (
            <span className="node-avatar">{initials(info.owner.name)}</span>
          ) : (
            <Users aria-hidden="true" />
          )}
          {info.owner.name}
        </EditChip>
      </NodeRow>,
    );
  if (display.tools && !info.tools.length && edit && !info.review)
    rows.push(
      <NodeRow key="tools" icon={Wrench} label="Tools">
        <EditChip field="tools" edit={edit} className="node-chip node-chip-empty">
          Add…
        </EditChip>
      </NodeRow>,
    );
  if (display.tools && info.tools.length)
    rows.push(
      <NodeRow key="tools" icon={Wrench} label="Tools">
        <EditChip field="tools" edit={edit} className="node-tools">
        {info.tools.slice(0, MAX_TOOLS).map((tool) => (
          <span key={tool.id} className="node-tool" title={tool.title}>
            <ToolLogo
              slug={logoSlug(tool.title)}
              fallback={
                <span className="step-tool-letter">
                  {tool.title.trim().charAt(0).toUpperCase()}
                </span>
              }
              size={12}
            />
          </span>
        ))}
        {info.tools.length > MAX_TOOLS && (
          <span
            className="node-row-muted"
            title={info.tools
              .slice(MAX_TOOLS)
              .map((t) => t.title)
              .join(", ")}
          >
            +{info.tools.length - MAX_TOOLS}
          </span>
        )}
        </EditChip>
      </NodeRow>,
    );
  const approval = display.approvals && info.approval;
  const flow =
    !info.review &&
    ((display.inputs && (info.input || info.inputs.length > 0)) ||
    (display.outputs && (info.output || info.outputs.length > 0)));
  if (!rows.length && !approval && !flow) return null;
  return (
    <>
      {flow && <Flow info={info} edit={edit} />}
      {flow && rows.length > 0 && <hr className="node-rule" />}
      {rows.length > 0 && <div className="node-rows">{rows}</div>}
      {approval && (
        <span className="step-flag" data-kind="approval">
          <UserCheck aria-hidden="true" />
          {info.approval} approves first
        </span>
      )}
    </>
  );
}
