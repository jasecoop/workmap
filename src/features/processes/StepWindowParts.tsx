// Pieces of the step window (Paper: "Process · step window redesign"): the
// status change, How it's done tabs, a tool picker with search, the
// potential-for-automation choice and the instructions list.
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowRight, FileText, Plus, Search, X } from "lucide-react";
import brain from "@/lib/brain";
import { logoSlug, ToolLogo } from "@/lib/tool-logo";
import { ChoiceSelect } from "@/components/choice-select";
import { referenceText } from "@/lib/entity-references.mjs";
import { toolTint } from "../onboarding/onboarding-tools";
import { LEVELS, LEVEL_LABELS, type AutomationLevel } from "./automation.mjs";
import { LevelIcon } from "./StepStatus";

/** "Status change: FROM ● Sent → TO ● Paid". */
export function StatusChange({
  from,
  to,
  states,
  record,
  onChange,
}: {
  from: string | null;
  to: string | null;
  states: { value: string; label: string; terminal?: boolean }[];
  record?: string;
  onChange: (field: "from" | "to", value: string | null) => void;
}) {
  const option = (s: { value: string; label: string }) => ({
    value: s.value,
    label: referenceText(s.label),
    icon: <span className="choice-state-dot" />,
  });
  return (
    <section className="step-section">
      <div className="step-section-heading">
        <h3>Status change</h3>
        <p>
          When this action is done, the {record ? record.toLowerCase() : "work"}{" "}
          moves to its next stage.
        </p>
      </div>
      <div className="step-status-change">
        {(["from", "to"] as const).map((field, i) => (
          <div className="step-status-side" key={field}>
            {i === 1 && (
              <span className="step-status-arrow" aria-hidden="true">
                <ArrowRight />
              </span>
            )}
            <div className="step-status-select">
              <span className="step-status-tag">
                {field === "from" ? "From" : "To"}
              </span>
              <ChoiceSelect
                label={field === "from" ? "From state" : "To state"}
                value={(field === "from" ? from : to) ?? ""}
                onChange={(value) => onChange(field, value || null)}
                placeholder="Choose a stage…"
                options={[
                  { value: "", label: "Not connected yet" },
                  ...states
                    .filter((s) => field !== "from" || !s.terminal)
                    .map(option),
                ]}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const levelHelp: Record<AutomationLevel, string> = {
  manual: "A person on the team does this themselves.",
  assisted: "A person does it, with an AI agent drafting or checking the work.",
  automated:
    "It runs without a person: an AI agent, or an automation inside one of your tools.",
};

/** How it's done: tabs joined to the panel they control. */
export function LevelTabs({
  level,
  onChange,
  children,
}: {
  level: AutomationLevel;
  onChange: (level: AutomationLevel) => void;
  children: ReactNode;
}) {
  return (
    <section className="step-section">
      <div className="step-section-heading">
        <h3>How it's done</h3>
      </div>
      <div className="step-tabs" data-level={level}>
        <div
          className="step-tab-list"
          role="tablist"
          aria-label="How it's done"
        >
          {LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              id={`step-tab-${l}`}
              aria-selected={level === l}
              aria-controls="step-tab-panel"
              data-level={l}
              className="step-tab"
              onClick={() => onChange(l)}
            >
              <LevelIcon level={l} />
              {LEVEL_LABELS[l]}
            </button>
          ))}
        </div>
        <div
          className="step-tab-panel"
          role="tabpanel"
          id="step-tab-panel"
          aria-labelledby={`step-tab-${level}`}
        >
          <p className="step-tab-help">{levelHelp[level]}</p>
          {children}
        </div>
      </div>
    </section>
  );
}

const tools = () =>
  brain.tools.filter((t) => !t.resourceType || t.resourceType === "tool");

function ToolBadge({ title }: { title: string }) {
  const tint = toolTint(title);
  return (
    <span
      className="tool-picker-logo"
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

/** Tools as chips, like on the map, with a search box to add more. */
export function ToolPicker({
  value,
  onChange,
}: {
  value: string[] | undefined;
  onChange: (tools: string[]) => void;
}) {
  const chosen = value ?? [];
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const all = tools();
  const q = query.trim().toLowerCase();
  const matches = all.filter(
    (t) => !chosen.includes(t.id) && (!q || t.title.toLowerCase().includes(q)),
  );
  const add = (id: string) => {
    onChange([...chosen, id]);
    setQuery("");
  };
  if (!all.length)
    return (
      <p className="window-field-hint">
        No tools yet. Add them in Resources → Tools.
      </p>
    );
  return (
    <div className="tool-picker">
      <div className="tool-picker-box">
        {chosen.map((id) => {
          const title = all.find((t) => t.id === id)?.title ?? id;
          return (
            <span className="tool-picker-chip" key={id}>
              <ToolBadge title={title} />
              {title}
              <button
                type="button"
                aria-label={`Remove ${title}`}
                onClick={() => onChange(chosen.filter((t) => t !== id))}
              >
                <X aria-hidden="true" />
              </button>
            </span>
          );
        })}
        <label className="tool-picker-search">
          <Search aria-hidden="true" />
          <input
            type="text"
            aria-label="Search tools to add"
            placeholder={chosen.length ? "Add a tool…" : "Search tools to add…"}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (matches[0]) add(matches[0].id);
              }
              if (e.key === "Backspace" && !query && chosen.length)
                onChange(chosen.slice(0, -1));
            }}
          />
        </label>
      </div>
      {open && matches.length > 0 && (
        <ul className="tool-picker-menu" role="listbox">
          {matches.slice(0, 8).map((t) => (
            <li key={t.id} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => add(t.id)}
              >
                <ToolBadge title={t.title} />
                <span>{t.title}</span>
                {t.summary && <small>{t.summary}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const potentialHelp: Record<AutomationLevel, string> = {
  manual: "It needs a person's judgement or hands.",
  assisted: "A person still does it, with an agent drafting or checking.",
  automated:
    "An agent or tool could run it, with a person approving if needed.",
};

/** "Does this action have potential for automation?" */
export function PotentialChoice({
  level,
  value,
  onChange,
}: {
  level: AutomationLevel;
  value: AutomationLevel;
  onChange: (value: AutomationLevel) => void;
}) {
  const options = LEVELS.slice(LEVELS.indexOf(level));
  return (
    <section className="step-section">
      <div className="step-section-heading">
        <h3>Does this action have potential for automation?</h3>
        <p>Sets the process's possible automation score.</p>
      </div>
      <div
        className="step-potential"
        role="radiogroup"
        aria-label="Potential for automation"
      >
        {options.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={value === l}
            data-level={l}
            className="step-potential-choice"
            onClick={() => onChange(l)}
          >
            <span className="step-potential-title">
              <span className="step-radio" aria-hidden="true" />
              {l === level
                ? `No, it stays ${l === "manual" ? "manual" : LEVEL_LABELS[l]}`
                : LEVEL_LABELS[l]}
            </span>
            <span className="step-potential-help">{potentialHelp[l]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Instructions: one short point per line, edited in place. */
export function InstructionsEditor({
  value,
  onChange,
  linked,
}: {
  value: string[] | undefined;
  onChange: (lines: string[]) => void;
  /** A separate instructions file this step links to, if any. */
  linked?: ReactNode;
}) {
  const lines = value ?? [];
  const inputs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const focus = (i: number) =>
    requestAnimationFrame(() => inputs.current[i]?.focus());
  const set = (i: number, text: string) =>
    onChange(lines.map((line, j) => (j === i ? text : line)));
  function key(i: number, e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      onChange([...lines.slice(0, i + 1), "", ...lines.slice(i + 1)]);
      focus(i + 1);
    }
    if (e.key === "Backspace" && !lines[i]) {
      e.preventDefault();
      onChange(lines.filter((_, j) => j !== i));
      focus(Math.max(0, i - 1));
    }
  }
  return (
    <aside
      className="step-instructions"
      aria-labelledby="step-instructions-title"
      data-finish="how"
    >
      <div className="step-instructions-heading">
        <h3 id="step-instructions-title">
          <FileText aria-hidden="true" />
          Instructions
          {lines.filter((l) => l.trim()).length > 0 && (
            <span>{lines.filter((l) => l.trim()).length}</span>
          )}
        </h3>
        <p>
          How to do this step well. One short point per line; people and agents
          both follow them.
        </p>
      </div>
      <ul className="step-instruction-list">
        {lines.map((line, i) => (
          <li key={i}>
            <span className="step-bullet" aria-hidden="true" />
            {/* Wraps and grows with its text; Enter starts the next line. */}
            <textarea
              ref={(el) => {
                inputs.current[i] = el;
              }}
              rows={1}
              aria-label={`Instruction ${i + 1}`}
              value={line}
              placeholder="Do this, and make sure of that"
              onChange={(e) => set(i, e.target.value)}
              onKeyDown={(e) => key(i, e)}
            />
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="step-instruction-add"
        onClick={() => {
          onChange([...lines, ""]);
          focus(lines.length);
        }}
      >
        <Plus aria-hidden="true" />
        Add an instruction
      </button>
      <p className="step-instructions-note">
        Press Enter for the next line. Saved as bullet points in the process
        file.
      </p>
      {linked}
    </aside>
  );
}
