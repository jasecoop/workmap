// Pieces of the add-element windows that keep their own state: who runs an
// automation, and the searchable list of existing workflows.
import { useState } from "react";
import { Bot, Plus, Search, Sparkles, User, Users, Workflow, X } from "lucide-react";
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
import {
  AI_APPS,
  REVIEW_CHANNELS,
  setWho,
  whoOf,
  type Who,
} from "./step-model.mjs";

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
    { id: "", name: "No area" },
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

/** Who answers for a step (a department or a person) and the objects it
 * reads. Both show on its card when switched on in Display. */
export function StepOwnerFields({
  value,
  onChange,
}: {
  value: LifecycleTransition;
  onChange: (value: LifecycleTransition) => void;
}) {
  const inputs = value.inputs ?? [];
  const objectName = (id: string) =>
    brain.objects.find((o) => o.id === id)?.name ?? id;
  const setInputs = (next: string[]) => {
    const step: LifecycleTransition = { ...value, inputs: next };
    if (!next.length) delete step.inputs;
    onChange(step);
  };
  return (
    <div className="window-field-pair">
      <WindowField label="Owner" optional>
        <ChoiceSelect
          label="Owner"
          value={value.owner ?? ""}
          onChange={(id) => {
            const step: LifecycleTransition = { ...value, owner: id || null };
            if (!id) delete step.owner;
            onChange(step);
          }}
          options={[
            {
              value: "",
              label: "No owner",
              icon: <span className="choice-icon-none" />,
            },
            ...brain.groups.map((g) => ({
              value: g.id,
              label: g.name,
              detail: "Area",
              icon: <Users aria-hidden="true" />,
            })),
            ...brain.people.map((p) => ({
              value: p.id,
              label: p.title,
              detail: p.role,
              icon: <InitialsAvatar name={p.title} />,
            })),
          ]}
        />
      </WindowField>
      <WindowField label="Objects it reads" optional>
        <div className="tool-picker">
          {inputs.length > 0 && (
            <div className="tool-picker-box">
              {inputs.map((id) => (
                <span className="tool-picker-chip" key={id}>
                  {objectName(id)}
                  <button
                    type="button"
                    aria-label={`Remove ${objectName(id)}`}
                    onClick={() => setInputs(inputs.filter((x) => x !== id))}
                  >
                    <X aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <ChoiceSelect
            label="Add an object"
            value=""
            onChange={(id) => id && setInputs([...inputs, id])}
            options={[
              { value: "", label: "Add an object…" },
              ...brain.objects
                .filter((o) => !inputs.includes(o.id))
                .map((o) => ({ value: o.id, label: o.name })),
            ]}
          />
        </div>
      </WindowField>
    </div>
  );
}

const skills = brain.tools.filter((t) => t.resourceType === "skill");

/** A person or an area: who does a human step, or who reviews. */
export function PersonOrAreaSelect({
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
      placeholder="Choose a person or an area…"
      options={[
        {
          value: "",
          label: "Choose a person or an area…",
          icon: <span className="choice-icon-none" />,
        },
        ...brain.people.map((p) => ({
          value: p.id,
          label: p.title,
          detail: p.role,
          icon: <InitialsAvatar name={p.title} />,
        })),
        ...brain.groups.map((g) => ({
          value: g.id,
          label: g.name,
          detail: "Area",
          icon: <Users aria-hidden="true" />,
        })),
      ]}
    />
  );
}

/** Which AI: an agent, a skill, or an AI app on its own. */
function AISelect({
  value,
  onChange,
}: {
  value: LifecycleTransition;
  onChange: (id: string | null, kind: "agent" | "skill" | "app") => void;
}) {
  const current = value.agent
    ? `agent:${value.agent}`
    : value.ai
      ? AI_APPS.includes(value.ai)
        ? `app:${value.ai}`
        : `skill:${value.ai}`
      : "";
  return (
    <ChoiceSelect
      label="Which AI?"
      value={current}
      placeholder="Choose an agent, a skill or an AI app…"
      onChange={(choice) => {
        const [kind, ...rest] = choice.split(":");
        onChange(rest.join(":") || null, (kind || "agent") as "agent");
      }}
      options={[
        {
          value: "",
          label: "Choose an agent, a skill or an AI app…",
          icon: <span className="choice-icon-none" />,
        },
        ...brain.agents.map((a) => ({
          value: `agent:${a.id}`,
          label: a.title,
          detail: "Agent",
          icon: (
            <span className="choice-icon-agent">
              <Bot aria-hidden="true" />
            </span>
          ),
        })),
        ...skills.map((s) => ({
          value: `skill:${s.id}`,
          label: s.title,
          detail: "Skill",
          icon: <Sparkles aria-hidden="true" />,
        })),
        ...AI_APPS.map((app) => ({
          value: `app:${app}`,
          label: app,
          detail: "AI app",
          icon: <Bot aria-hidden="true" />,
        })),
      ]}
    />
  );
}

/**
 * Who does a step: a human (a person or an area) or AI (an agent, a skill or
 * an AI app). Reviews ask who reviews; other steps also list their tools.
 */
export function StepWhoFields({
  value,
  onChange,
}: {
  value: LifecycleTransition;
  onChange: (value: LifecycleTransition) => void;
}) {
  const who = whoOf(value);
  const [mode, setMode] = useState<Who>(who ?? "human");
  const question = value.review ? "Who reviews?" : "Who does it?";
  const setTools = (tools: string[]) => {
    const next: LifecycleTransition = { ...value, tools };
    if (!tools.length) delete next.tools;
    onChange(next);
  };
  return (
    <section className="step-section" data-finish="who">
      <WindowField label={question}>
        <Segmented
          label={question}
          value={mode}
          options={[
            [
              "human",
              <span className="who-option" key="human">
                <User aria-hidden="true" /> Human
              </span>,
            ],
            [
              "ai",
              <span className="who-option" key="ai">
                <Bot aria-hidden="true" /> AI
              </span>,
            ],
          ]}
          onChange={(next) => {
            setMode(next);
            if (next !== who) onChange(setWho(value, next));
          }}
        />
      </WindowField>
      {mode === "human" ? (
        <WindowField
          label="Which person or area?"
          hint="Pick an area when anyone in it can do it."
        >
          <PersonOrAreaSelect
            label="Which person or area?"
            value={value.by}
            onChange={(id) => onChange(setWho(value, "human", id))}
          />
        </WindowField>
      ) : (
        <WindowField label="Which AI?" hint="An agent, a skill or an AI app.">
          <AISelect
            value={value}
            onChange={(id, kind) => onChange(setWho(value, "ai", id, kind))}
          />
        </WindowField>
      )}
      {!value.review && (
        <WindowField label="Tools used" optional>
          <ToolPicker value={value.tools} onChange={setTools} />
        </WindowField>
      )}
    </section>
  );
}

/** "Needs review": adds a Review step after this one, with who reviews. */
export function NeedsReviewField({
  reviewer,
  title,
  onChange,
}: {
  /** Who reviews, "" for not chosen yet, or null when it's off. */
  reviewer: string | null;
  title: string;
  onChange: (reviewer: string | null) => void;
}) {
  const on = reviewer !== null;
  return (
    <section className="step-section needs-review">
      <label className="needs-review-switch">
        <span>
          <strong>Needs review</strong>
          <small>Adds a Review step after this one</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => onChange(e.target.checked ? "" : null)}
        />
      </label>
      {on && (
        <>
          <WindowField label="Who reviews?">
            <PersonOrAreaSelect
              label="Who reviews?"
              value={reviewer}
              onChange={(id) => onChange(id ?? "")}
            />
          </WindowField>
          <p className="needs-review-adds">
            <Plus aria-hidden="true" />
            <span>
              Adds <strong>Review: {referenceText(title) || "this step"}</strong>{" "}
              next on the map. If changes are needed, it comes back here.
            </span>
          </p>
        </>
      )}
    </section>
  );
}

/** A review: where it's asked, what to check, and how the reviewer answers. */
export function ReviewFields({
  value,
  onChange,
}: {
  value: LifecycleTransition;
  onChange: (value: LifecycleTransition) => void;
}) {
  const review = value.review ?? {};
  const set = (patch: Partial<NonNullable<LifecycleTransition["review"]>>) => {
    const next = { ...review, ...patch };
    for (const key of Object.keys(next) as (keyof typeof next)[])
      if (next[key] === "" || next[key] === undefined) delete next[key];
    onChange({ ...value, review: next });
  };
  const channel = REVIEW_CHANNELS.find(([v]) => v === review.via)?.[1];
  return (
    <section className="step-section review-fields">
      <div data-finish="where">
      <WindowField label="Where is it asked?" hint="How the reviewer hears about it.">
        <div className="window-chips">
          {REVIEW_CHANNELS.map(([via, text]) => (
            <button
              key={via}
              type="button"
              className="window-chip window-chip-toggle"
              aria-pressed={review.via === via}
              onClick={() => set({ via: review.via === via ? undefined : via })}
            >
              {text}
            </button>
          ))}
        </div>
        {review.via && review.via !== "in-person" && (
          <input
            aria-label={review.via === "email" ? "Email address" : review.via === "slack" ? "Channel" : "Which tool, and where"}
            placeholder={
              review.via === "email"
                ? "helen@example.com"
                : review.via === "slack"
                  ? "#sales-approvals"
                  : "GitHub pull request"
            }
            value={review.where ?? ""}
            onChange={(e) => set({ where: e.target.value })}
          />
        )}
      </WindowField>
      </div>
      <div data-finish="checks">
      <WindowField label="What do they check?" hint="One line each.">
        <textarea
          aria-label="What do they check?"
          rows={3}
          placeholder={"The price matches the quote\nThe customer's name is right"}
          value={(review.checks ?? []).join("\n")}
          onChange={(e) => {
            const checks = e.target.value.split("\n");
            set({ checks: checks.some((l) => l.trim()) ? checks : undefined });
          }}
        />
      </WindowField>
      </div>
      <div data-finish="answers">
      <WindowField
        label="How do they answer?"
        hint={channel ? `What each answer looks like in ${channel}.` : "What each answer looks like."}
      >
        <div className="review-answers">
          <label>
            <span data-answer="approved">Approved</span>
            <input
              aria-label="How they approve"
              placeholder="React with ✅"
              value={review.approved ?? ""}
              onChange={(e) => set({ approved: e.target.value })}
            />
          </label>
          <label>
            <span data-answer="changes">Changes needed</span>
            <input
              aria-label="How they ask for changes"
              placeholder="Reply in the thread with what to change"
              value={review.changes ?? ""}
              onChange={(e) => set({ changes: e.target.value })}
            />
          </label>
        </div>
      </WindowField>
      </div>
    </section>
  );
}
