// Pieces of the add-element windows that keep their own state: who runs an
// automation, and the searchable list of existing workflows.
import { useState } from "react";
import { Bot, Search, Workflow } from "lucide-react";
import { ChoiceSelect, InitialsAvatar } from "@/components/choice-select";
import brain from "../../lib/brain";
import { referenceText } from "../../lib/entity-references.mjs";
import type { LifecycleTransition } from "./lifecycle-types";
import { referenceWouldCycle } from "./process-navigation";
import { Segmented, WindowField } from "./ElementWindow";
import {
  LEVELS,
  levelOf,
  potentialOf,
  type AutomationLevel,
} from "./automation.mjs";
import { LevelTabs, PotentialChoice, ToolPicker } from "./StepWindowParts";

export const stepTools = brain.tools.filter(
  (t) => !t.resourceType || t.resourceType === "tool",
);

export function PersonSelect({
  label,
  value,
  onChange,
  empty,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  empty: string;
}) {
  return (
    <ChoiceSelect
      label={label}
      value={value ?? ""}
      onChange={(id) => onChange(id || null)}
      options={[
        {
          value: "",
          label: empty,
          icon: <span className="choice-icon-none" />,
        },
        ...brain.people.map((p) => ({
          value: p.id,
          label: p.title,
          detail: p.role,
          icon: <InitialsAvatar name={p.title} />,
        })),
      ]}
    />
  );
}

/** Pick an agent: one that runs a step, or helps a person with it. */
export function AgentSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (id: string | null) => void;
}) {
  return (
    <ChoiceSelect
      label={label}
      value={value ?? ""}
      onChange={(id) => onChange(id || null)}
      placeholder="Choose an agent…"
      options={[
        {
          value: "",
          label: "Choose an agent…",
          icon: <span className="choice-icon-none" />,
        },
        ...brain.agents.map((a) => ({
          value: a.id,
          label: a.title,
          icon: (
            <span className="choice-icon-agent">
              <Bot aria-hidden="true" />
            </span>
          ),
        })),
      ]}
    />
  );
}

export function ToolChips({
  value,
  onChange,
}: {
  value: string[] | undefined;
  onChange: (tools: string[]) => void;
}) {
  const chosen = value ?? [];
  if (!stepTools.length)
    return (
      <p className="window-field-hint">
        No tools yet. Add them in Resources → Tools.
      </p>
    );
  return (
    <div className="window-chips">
      {stepTools.map((tool) => {
        const on = chosen.includes(tool.id);
        return (
          <button
            key={tool.id}
            type="button"
            className="window-chip window-chip-toggle"
            aria-pressed={on}
            onClick={() =>
              onChange(
                on
                  ? chosen.filter((id) => id !== tool.id)
                  : [...chosen, tool.id],
              )
            }
          >
            {tool.title}
          </button>
        );
      })}
    </div>
  );
}

/** Who runs an automation (an agent or a tool), and whether a person approves it. */
export function AutomationRunner({
  value,
  onChange,
}: {
  value: LifecycleTransition;
  onChange: (value: LifecycleTransition) => void;
}) {
  const [mode, setMode] = useState<"agent" | "tool">(
    value.agent || !value.tools?.length ? "agent" : "tool",
  );
  const setTools = (tools: string[]) => {
    const next: LifecycleTransition = { ...value, tools };
    if (!tools.length) delete next.tools;
    onChange(next);
  };
  return (
    <>
      <WindowField label="Who runs it?">
        <Segmented
          label="Who runs it?"
          value={mode}
          options={[
            ["agent", "An AI agent"],
            ["tool", "A tool's own automation"],
          ]}
          onChange={(next) => {
            setMode(next);
            if (next === "tool" && value.agent)
              onChange({ ...value, agent: null });
          }}
        />
      </WindowField>
      <div className="window-field-pair">
        {mode === "agent" && (
          <WindowField
            label="Agent"
            hint={
              brain.agents.length
                ? undefined
                : "No agents yet. Add one on the Agents page."
            }
          >
            <AgentSelect
              label="Agent"
              value={value.agent}
              onChange={(agent) => onChange({ ...value, agent })}
            />
          </WindowField>
        )}
        <ApprovalField value={value} onChange={onChange} />
      </div>
      <WindowField label={mode === "agent" ? "Tools it uses" : "Which tool"}>
        <ToolPicker value={value.tools} onChange={setTools} />
      </WindowField>
    </>
  );
}

/** Who must approve a step before the work moves on. Any step can need it. */
export function ApprovalField({
  value,
  onChange,
}: {
  value: LifecycleTransition;
  onChange: (value: LifecycleTransition) => void;
}) {
  return (
    <WindowField label="Needs approval from" optional>
      <PersonSelect
        label="Needs approval from"
        value={value.approval}
        empty="No approval needed"
        onChange={(approval) => {
          const next: LifecycleTransition = { ...value, approval };
          if (!approval) delete next.approval;
          onChange(next);
        }}
      />
    </WindowField>
  );
}

/**
 * How a step is done (manual, AI-assisted or automated): tabs, and the fields
 * each one needs underneath: who does it, the AI that helps or the agent that
 * runs it, who approves it and the tools it uses. Then whether it could be
 * automated further.
 */
export function StepAutomationFields({
  value,
  onChange,
}: {
  value: LifecycleTransition;
  onChange: (value: LifecycleTransition) => void;
}) {
  const level = levelOf(value);
  const could = potentialOf(value);
  function setLevel(next: AutomationLevel) {
    const step: LifecycleTransition = {
      ...value,
      trigger: next === "automated" ? "automatic" : "manual",
      automation: next,
    };
    // Manual is the default, so the file stays as it was.
    if (next === "manual") {
      delete step.automation;
      step.agent = null;
    }
    // An automated step is run by its agent, not a person.
    if (next === "automated") step.by = null;
    if (LEVELS.indexOf(could) <= LEVELS.indexOf(next))
      delete step.automation_potential;
    onChange(step);
  }
  const setTools = (tools: string[]) => {
    const next: LifecycleTransition = { ...value, tools };
    if (!tools.length) delete next.tools;
    onChange(next);
  };
  return (
    <>
      <LevelTabs level={level} onChange={setLevel}>
        {level === "automated" ? (
          <AutomationRunner value={value} onChange={onChange} />
        ) : (
          <>
            <div className="window-field-pair">
              <WindowField label="Who completes this action?">
                <PersonSelect
                  label="Who completes this action?"
                  value={value.by}
                  empty="Anyone on the team"
                  onChange={(by) => onChange({ ...value, by })}
                />
              </WindowField>
              {level === "assisted" ? (
                <WindowField
                  label="Which AI helps?"
                  hint={
                    brain.agents.length
                      ? undefined
                      : "No agents yet. Add one on the Agents page."
                  }
                >
                  <AgentSelect
                    label="Which AI helps?"
                    value={value.agent}
                    onChange={(agent) => onChange({ ...value, agent })}
                  />
                </WindowField>
              ) : (
                <ApprovalField value={value} onChange={onChange} />
              )}
            </div>
            {level === "assisted" && (
              <ApprovalField value={value} onChange={onChange} />
            )}
            <WindowField label="Tools used">
              <ToolPicker value={value.tools} onChange={setTools} />
            </WindowField>
          </>
        )}
      </LevelTabs>
      {level !== "automated" && (
        <PotentialChoice
          level={level}
          value={could}
          onChange={(choice) => {
            const next: LifecycleTransition = {
              ...value,
              automation_potential: choice,
            };
            if (choice === level) delete next.automation_potential;
            onChange(next);
          }}
        />
      )}
    </>
  );
}

/** Pick an existing workflow, grouped by department. */
export function WorkflowChooser({
  value,
  processId,
  onChange,
}: {
  value: string;
  processId: string;
  onChange: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const matches = brain.processes.filter(
    (p) =>
      p.process_role !== "company-root" &&
      (!q || referenceText(p.title).toLowerCase().includes(q)),
  );
  const groups = [
    ...brain.groups.map((g) => ({ id: g.id, name: g.name })),
    { id: "", name: "No department" },
  ]
    .map((g) => ({
      ...g,
      items: matches.filter((p) => (p.group ?? "") === g.id),
    }))
    .filter((g) => g.items.length);
  return (
    <>
      <div className="sipoc-search">
        <Search aria-hidden="true" />
        <input
          aria-label="Find a workflow"
          placeholder="Find a workflow"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="window-list" role="listbox" aria-label="Workflows">
        {groups.map((g) => (
          <div key={g.id || "none"}>
            <p className="window-list-group">{g.name}</p>
            {g.items.map((p) => {
              const cycle =
                p.id === processId || referenceWouldCycle(p.id, processId);
              return (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={value === p.id}
                  disabled={cycle}
                  onClick={() => onChange(p.id)}
                >
                  <span
                    className="element-tile"
                    data-tone="workflow"
                    aria-hidden="true"
                  >
                    <Workflow />
                  </span>
                  <span>
                    <strong>{referenceText(p.title)}</strong>
                    <small>
                      {cycle
                        ? p.id === processId
                          ? "This workflow"
                          : "Already contains this workflow"
                        : `${p.steps.length} steps`}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
        ))}
        {!groups.length && (
          <p className="sipoc-results-empty">No workflows match “{query}”.</p>
        )}
      </div>
    </>
  );
}
