// Pieces of the add-element windows that keep their own state: who runs an
// automation, and the searchable list of existing workflows.
import { useState } from "react";
import { Search, Workflow } from "lucide-react";
import brain from "../../lib/brain";
import { referenceText } from "../../lib/entity-references.mjs";
import type { LifecycleTransition } from "./lifecycle-types";
import { referenceWouldCycle } from "./process-navigation";
import { Segmented, WindowField } from "./ElementWindow";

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
    <select
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">{empty}</option>
      {brain.people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.title}
          {p.role ? ` · ${p.role}` : ""}
        </option>
      ))}
    </select>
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
      <WindowField label="Who runs it">
        <Segmented
          label="Who runs it"
          value={mode}
          options={[
            ["agent", "An agent"],
            ["tool", "A tool"],
          ]}
          onChange={(next) => {
            setMode(next);
            if (next === "tool" && value.agent)
              onChange({ ...value, agent: null });
          }}
        />
      </WindowField>
      {mode === "agent" ? (
        <WindowField
          label="Agent"
          hint={
            brain.agents.length
              ? undefined
              : "No agents yet. Add one on the Agents page."
          }
        >
          <select
            aria-label="Agent"
            value={value.agent ?? ""}
            onChange={(e) =>
              onChange({ ...value, agent: e.target.value || null })
            }
          >
            <option value="">Choose an agent…</option>
            {brain.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </WindowField>
      ) : null}
      <WindowField
        label={mode === "agent" ? "Tools it uses" : "Which tool"}
        optional={mode === "agent"}
      >
        <ToolChips value={value.tools} onChange={setTools} />
      </WindowField>
      <div className="window-switch-row">
        <div>
          <strong>Needs a person's approval</strong>
          <small>Someone checks the result before the work moves on</small>
        </div>
        <button
          type="button"
          role="switch"
          className="window-switch"
          aria-label="Needs a person's approval"
          aria-checked={value.approval !== undefined && value.approval !== null}
          disabled={!brain.people.length}
          onClick={() =>
            onChange({
              ...value,
              approval: value.approval ? null : (brain.people[0]?.id ?? null),
            })
          }
        />
      </div>
      {value.approval && (
        <WindowField label="Who approves">
          <PersonSelect
            label="Who approves"
            value={value.approval}
            empty="Choose a person…"
            onChange={(approval) => onChange({ ...value, approval })}
          />
        </WindowField>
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
