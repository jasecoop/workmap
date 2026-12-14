// The rows on a step's card (Paper: "Workmap · map nodes", ⑥ Action ·
// everything on): IN, OUT, TOOLS, BY and OWNER as label + text, then the
// approval. Plain text on the card's tint, no boxes. Which rows show is each
// person's choice (card-display.ts).
import { Bot, Sparkles, UserCheck, Users, Zap } from "lucide-react";
import { AI_APPS, REVIEW_CHANNELS, whoOf, type Who } from "./step-model.mjs";
import type { ReactNode } from "react";
import brain from "@/lib/brain";
import { logoSlug, ToolLogo } from "@/lib/tool-logo";
import { LEVEL_LABELS, isCountedStep, levelOf, type AutomationLevel } from "./automation.mjs";
import type { CardDisplay } from "./card-display";
import type { LifecycleTransition, ProcessContainer } from "./lifecycle-types";
import { initials } from "./StepStatus";
import { referenceText } from "@/lib/entity-references.mjs";

type Runner = { name: string; kind: "person" | "area" | "agent" | "system" };
export type StepCardInfo = {
  inputs: string[];
  output?: { object: string; state: string };
  tools: { id: string; title: string }[];
  level?: AutomationLevel;
  runner?: Runner;
  owner?: { name: string; kind: "person" | "department"; detail?: string };
  approval?: string;
  /** Human or AI, which colours the card and names BY. */
  who?: Who | null;
  /** A review's channel, and what happens on each answer. */
  via?: { channel: string; where?: string };
  outcomes?: { approved: string; changes: string };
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
  steps: LifecycleTransition[] = container.transitions,
): StepCardInfo {
  const level = isCountedStep(step) ? levelOf(step) : undefined;
  const who = isCountedStep(step) ? whoOf(step) : undefined;
  const r = step.review;
  const reviewed = r
    ? steps.find((t) => t.id === step.after)?.title
    : undefined;
  const object = brain.objects.find((o) => o.id === container.object)?.name;
  const to = container.states.find((s) => s.value === step.to)?.label;
  return {
    inputs: (step.inputs ?? []).map(
      (id) => brain.objects.find((o) => o.id === id)?.name ?? id,
    ),
    output: object && to ? { object, state: to } : undefined,
    tools: (step.tools ?? []).map((id) => ({ id, title: toolTitle(id) })),
    level,
    who,
    runner: who ? doerOf(step, who) : level ? runnerOf(step, level) : undefined,
    via: r?.via
      ? {
          channel: REVIEW_CHANNELS.find(([v]) => v === r.via)?.[1] ?? r.via,
          where: r.where?.trim() || undefined,
        }
      : undefined,
    outcomes: r
      ? {
          approved: container.states.find((s) => s.value === step.to)?.label
            ? `Approved → ${container.states.find((s) => s.value === step.to)!.label}`
            : "Approved → carries on",
          changes: `Changes needed ↩ ${reviewed ? `back to ${referenceText(reviewed)}` : "back"}`,
        }
      : undefined,
    owner: ownerOf(step.owner),
    approval: person(step.approval)?.title ?? step.approval ?? undefined,
  };
}

function Row({
  label,
  level,
  who,
  children,
}: {
  label: string;
  level?: AutomationLevel;
  who?: Who | null;
  children: ReactNode;
}) {
  return (
    <div className="step-row" data-level={who ? undefined : level} data-who={who ?? undefined}>
      <span className="step-row-label">{label}</span>
      <span className="step-row-value">{children}</span>
    </div>
  );
}

const ObjectName = ({ name }: { name: string }) => (
  <span className="step-object">
    <i aria-hidden="true" />
    {name}
  </span>
);

const levelIcons = { manual: null, assisted: Sparkles, automated: Zap };
const MAX_TOOLS = 3;

export function StepCardRows({
  info,
  display,
}: {
  info: StepCardInfo;
  display: CardDisplay;
}) {
  const rows: ReactNode[] = [];
  if (display.inputs && info.inputs.length)
    rows.push(
      <Row key="in" label="In">
        {info.inputs.map((name) => (
          <ObjectName key={name} name={name} />
        ))}
      </Row>,
    );
  if (display.outputs && info.output)
    rows.push(
      <Row key="out" label="Out">
        <ObjectName name={info.output.object} />
        <span className="step-row-muted">→ {info.output.state}</span>
      </Row>,
    );
  if (display.tools && info.tools.length)
    rows.push(
      <Row key="tools" label="Tools">
        {info.tools.slice(0, MAX_TOOLS).map((tool) => (
          <span key={tool.id} className="step-tool" title={tool.title}>
            <ToolLogo
              slug={logoSlug(tool.title)}
              fallback={
                <span className="step-tool-letter">
                  {tool.title.trim().charAt(0).toUpperCase()}
                </span>
              }
              size={13}
            />
            {tool.title}
          </span>
        ))}
        {info.tools.length > MAX_TOOLS && (
          <span
            className="step-row-muted"
            title={info.tools
              .slice(MAX_TOOLS)
              .map((t) => t.title)
              .join(", ")}
          >
            +{info.tools.length - MAX_TOOLS}
          </span>
        )}
      </Row>,
    );
  if (info.via)
    rows.push(
      <Row key="via" label="Via">
        <span className="step-who">
          <strong>{info.via.channel}</strong>
        </span>
        {info.via.where && (
          <span className="step-row-muted">· {info.via.where}</span>
        )}
      </Row>,
    );
  if (display.doneBy && info.who) {
    const runner = info.runner;
    rows.push(
      <Row key="by" label="By" who={info.who}>
        <span className="step-who">
          {(runner?.kind === "person" || runner?.kind === "area") &&
            (runner.kind === "person" ? (
              <span className="step-row-avatar">{initials(runner.name)}</span>
            ) : (
              <Users aria-hidden="true" />
            ))}
          {runner?.kind === "agent" && <Bot aria-hidden="true" />}
          {runner && <strong>{runner.name}</strong>}
        </span>
        <span className="step-by-level">
          {runner ? "· " : ""}
          {info.who === "ai" ? "AI" : "Human"}
        </span>
      </Row>,
    );
  } else if (display.doneBy && info.level) {
    const LevelIcon = levelIcons[info.level];
    const runner = info.runner;
    rows.push(
      <Row key="by" label="By" level={info.level}>
        <span className="step-who">
          {runner?.kind === "person" && (
            <span className="step-row-avatar">{initials(runner.name)}</span>
          )}
          {runner?.kind === "agent" && <Bot aria-hidden="true" />}
          {runner?.kind === "system" && <Zap aria-hidden="true" />}
          {!runner && LevelIcon && <LevelIcon aria-hidden="true" />}
          {runner && <strong>{runner.name}</strong>}
        </span>
        <span className="step-by-level">
          {runner ? "· " : ""}
          {LEVEL_LABELS[info.level]}
        </span>
      </Row>,
    );
  }
  if (display.owner && info.owner)
    rows.push(
      <Row key="owner" label="Owner">
        <span className="step-who">
          {info.owner.kind === "person" ? (
            <span className="step-row-avatar">{initials(info.owner.name)}</span>
          ) : (
            <Users aria-hidden="true" />
          )}
          <strong>{info.owner.name}</strong>
        </span>
        {info.owner.detail && (
          <span className="step-row-muted">· {info.owner.detail}</span>
        )}
      </Row>,
    );
  const approval = display.approvals && info.approval;
  if (!rows.length && !approval && !info.outcomes) return null;
  return (
    <>
      {rows.length > 0 && <div className="step-rows">{rows}</div>}
      {info.outcomes && (
        <div className="step-rows step-outcomes">
          <Row label="If OK">{info.outcomes.approved}</Row>
          <Row label="If not">
            <span className="step-changes">{info.outcomes.changes}</span>
          </Row>
        </div>
      )}
      {approval && (
        <span className="step-flag" data-kind="approval">
          <UserCheck aria-hidden="true" />
          {info.approval} approves first
        </span>
      )}
    </>
  );
}
