// The line at the bottom of a step's card: how it's done (manual, AI-assisted
// or automated) and who does it. See automation.mjs for the levels.
import { Bot, Hand, Info, Sparkles, Zap, type LucideIcon } from "lucide-react";
import brain from "@/lib/brain";
import {
  LEVEL_LABELS,
  automationSummary,
  levelOf,
  type AutomationLevel,
} from "./automation.mjs";
import type { LifecycleTransition } from "./lifecycle-types";
import { readiness } from "./step-model.mjs";

export type StepStatus = {
  level: AutomationLevel;
  person?: string;
  agent?: string;
  approval?: string;
};

const icons: Record<AutomationLevel, LucideIcon> = {
  manual: Hand,
  assisted: Sparkles,
  automated: Zap,
};

const personName = (id?: string | null) =>
  id ? (brain.people.find((p) => p.id === id)?.title ?? id) : undefined;
const agentName = (id?: string | null) =>
  id ? (brain.agents.find((a) => a.id === id)?.title ?? id) : undefined;

export function stepStatus(step: LifecycleTransition): StepStatus {
  const level = levelOf(step);
  return {
    level,
    // An automated step is run by its agent, not a person.
    person: level === "automated" ? undefined : personName(step.by),
    agent: level === "manual" ? undefined : agentName(step.agent),
    approval: personName(step.approval),
  };
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (
    parts.length > 1 ? parts[0][0] + parts.at(-1)![0] : name.slice(0, 1)
  ).toUpperCase();
}

export function LevelIcon({ level }: { level: AutomationLevel }) {
  const Icon = icons[level];
  return (
    <span className="step-level-icon" data-level={level}>
      <Icon aria-hidden="true" />
    </span>
  );
}

export function StepStatusLine({ status }: { status: StepStatus }) {
  const who = status.person ?? status.agent;
  return (
    <div className="step-status" data-level={status.level}>
      <span className="step-level">
        <LevelIcon level={status.level} />
        {LEVEL_LABELS[status.level]}
      </span>
      {who && (
        <span
          className="step-who"
          title={[status.person, status.agent].filter(Boolean).join(" with ")}
        >
          {status.person && (
            <span className="step-avatar">{initials(status.person)}</span>
          )}
          {status.agent && (
            <span className="step-avatar step-avatar-agent">
              <Bot aria-hidden="true" />
            </span>
          )}
          <span className="step-who-name">{who}</span>
        </span>
      )}
    </div>
  );
}

type Summary = {
  total: number;
  counts: Record<AutomationLevel, number>;
  left: number;
};

// At the bottom of the map: how much of it is automated, and a filter that
// fades back the steps you're not looking at.
export function AutomationFilterBar({
  summary,
  filter,
  onChange,
}: {
  summary: Summary;
  filter: "all" | "left" | "automated";
  onChange: (filter: "all" | "left" | "automated") => void;
}) {
  const { total, counts } = summary;
  const options = [
    ["all", "All steps", total],
    ["left", "Left to automate", summary.left],
    ["automated", "Automated", counts.automated],
  ] as const;
  return (
    <div className="automation-filter nodrag nopan">
      <div className="automation-progress">
        <span>
          {counts.automated} of {total} {total === 1 ? "step" : "steps"}{" "}
          automated
        </span>
        <span className="automation-progress-bar" aria-hidden="true">
          {(["automated", "assisted", "manual"] as const).map((level) =>
            counts[level] ? (
              <i
                key={level}
                data-level={level}
                style={{ flexGrow: counts[level] }}
              />
            ) : null,
          )}
        </span>
      </div>
      <div className="automation-filter-options" role="group" aria-label="Show">
        {options.map(([value, label, count]) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => onChange(value)}
          >
            {label}
            <span>{count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// In the row under a process's title: how automated it is now, and how far
// it could go if each step reached what it "could become".
export function AutomationScore({
  steps,
}: {
  steps: Parameters<typeof automationSummary>[0];
}) {
  const summary = automationSummary(steps);
  if (!summary.total) return null;
  return (
    <div
      className="automation-score"
      title={`${summary.counts.automated} automated, ${summary.counts.assisted} AI-assisted and ${summary.counts.manual} manual ${summary.total === 1 ? "step" : "steps"}`}
    >
      <span className="automation-score-label">Automation</span>
      <div className="automation-score-value">
        <strong>{summary.score}%</strong>
        <span>now</span>
        {summary.potential > summary.score && (
          <>
            <span className="automation-score-sep" aria-hidden="true">
              ·
            </span>
            <strong className="automation-score-possible">
              {summary.potential}%
            </strong>
            <span>possible</span>
          </>
        )}
      </div>
      <span className="automation-score-bar" aria-hidden="true">
        <i style={{ width: `${summary.potential}%` }} data-kind="possible" />
        <i style={{ width: `${summary.score}%` }} data-kind="now" />
      </span>
    </div>
  );
}

// Along the bottom of a map: how many steps are finished, with a button that
// fades the rest so the ones still to finish stand out.
export function ReadyBar({
  steps,
  reviews = false,
  finishOnly,
  onChange,
}: {
  steps: Parameters<typeof readiness>[0];
  /** The map has review steps, so say what they need too. */
  reviews?: boolean;
  finishOnly: boolean;
  onChange: (finishOnly: boolean) => void;
}) {
  const { total, ready, toFinish } = readiness(steps);
  return (
    <div className="automation-filter ready-bar nodrag nopan">
      <div className="automation-progress">
        <span>
          {ready} of {total} {total === 1 ? "step" : "steps"} ready
        </span>
        {/* What "ready" means, on hover or focus (Paper board ⑪). */}
        <span className="ready-bar-info">
          <button
            type="button"
            aria-label="What ready means"
            aria-describedby="ready-bar-tip"
          >
            <Info aria-hidden="true" />
          </button>
          <span id="ready-bar-tip" role="tooltip" className="ready-bar-tip">
            <strong>A step is ready when it says</strong>
            <span className="ready-bar-tip-list">
              <span>Who does it</span>
              <span>How it's done</span>
            </span>
            <small>
              {reviews &&
                "Reviews also say where they're asked, what to check and how they answer. "}
              Ready means someone could pick it up, not that the work is
              done.
            </small>
          </span>
        </span>
        <span className="ready-bar-cells" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <i key={i} data-done={i < ready || undefined} />
          ))}
        </span>
      </div>
      {toFinish > 0 && (
        <div className="automation-filter-options" role="group" aria-label="Show">
          <button
            type="button"
            aria-pressed={finishOnly}
            onClick={() => onChange(!finishOnly)}
          >
            {finishOnly ? "Show all" : `Show ${toFinish} to finish`}
          </button>
        </div>
      )}
    </div>
  );
}
