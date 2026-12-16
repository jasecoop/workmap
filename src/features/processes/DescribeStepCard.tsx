// The card for adding a step by describing it (Paper: "Workmap · add step
// with AI", ⑦). It stands on the map where the person clicked: they type
// one line, press Enter, and their AI turns it into the step in place.
import { useEffect, useMemo, useRef, useState } from "react";
import { Box, Loader2, Plus, Search, User, Wrench } from "lucide-react";
import brain from "../../lib/brain";
import { AddForm } from "./AddToWorkmap";
import { addToWorkmap, defaultArea, stepCount, type AddKind } from "./add-to-workmap";
import "./describe-step.css";

export type DescribePhase = "typing" | "working" | "error";

type Mention = { key: string; id: string; name: string; kind: string };

/** The Add row's buttons, and what each one lists (Paper Pb12 ⑧). */
const ADD_BUTTONS = [
  { kind: "object", label: "Object", lists: ["Object"], icon: <Box aria-hidden="true" /> },
  { kind: "tool", label: "Tool", lists: ["Tool", "Skill"], icon: <Wrench aria-hidden="true" /> },
  { kind: "person", label: "Person", lists: ["Person"], icon: <User aria-hidden="true" /> },
  { kind: "area", label: "Area", lists: ["Area"], icon: <i className="add-row-area" aria-hidden="true" /> },
] as const;
const COUNT_KIND: Record<string, AddKind> = {
  Object: "object",
  Tool: "tool",
  Skill: "skill",
  Person: "person",
  Area: "area",
  Agent: "agent",
};

/** Everything @ can name: objects, people, areas, tools and agents. */
function mentionables(): Mention[] {
  return [
    ...brain.objects.map((o) => ({ key: `object:${o.id}`, id: o.id, name: o.name, kind: "Object" })),
    ...brain.people.map((p) => ({ key: `person:${p.id}`, id: p.id, name: p.title, kind: "Person" })),
    ...brain.groups.map((g) => ({ key: `group:${g.id}`, id: g.id, name: g.name, kind: "Area" })),
    ...brain.tools
      .filter((t) => t.resourceType !== "asset")
      .map((t) => ({
        key: `tool:${t.id}`,
        id: t.id,
        name: t.title,
        kind: t.resourceType === "skill" ? "Skill" : "Tool",
      })),
    ...brain.agents.map((a) => ({ key: `agent:${a.id}`, id: a.id, name: a.title || a.id, kind: "Agent" })),
  ].filter((m) => m.name);
}

export function DescribeStepCard({
  text,
  phase,
  error,
  ai,
  onText,
  onSubmit,
  onCancel,
  onPlaceEmpty,
  onFolderChanged,
}: {
  text: string;
  phase: DescribePhase;
  error?: string;
  /** The AI that answers, or null when none is connected. */
  ai: string | null | undefined;
  onText: (text: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onPlaceEmpty: () => void;
  /** Something was added to the folder from the Add row. */
  onFolderChanged?: (before: string, after: string) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<{ text: string; start: number } | null>(null);
  const [active, setActive] = useState(0);
  const [seconds, setSeconds] = useState(0);
  // The Add row's picker: which kind, its search, and the New form.
  const [picker, setPicker] = useState<(typeof ADD_BUTTONS)[number] | null>(null);
  const [pickQuery, setPickQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `added`: the folder changed
  const all = useMemo(() => mentionables(), [added]);
  const picks = picker
    ? all
        .filter(
          (m) =>
            (picker.lists as readonly string[]).includes(m.kind) &&
            m.name.toLowerCase().includes(pickQuery.trim().toLowerCase()),
        )
        .map((m) => ({ ...m, steps: stepCount(COUNT_KIND[m.kind], m.id) }))
        .sort((a, b) => b.steps - a.steps)
        .slice(0, 8)
    : [];
  useEffect(() => {
    if (!picker) return;
    const away = (e: MouseEvent) => {
      if (!card.current?.contains(e.target as Node)) setPicker(null);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [picker]);
  function closePicker() {
    setPicker(null);
    setPickQuery("");
    setAdding(false);
  }
  /** A pick from the Add row goes into the line as a mention, at the caret. */
  function mention(name: string) {
    const el = input.current;
    const caret = el?.selectionStart ?? text.length;
    const before = text.slice(0, caret);
    const pad = before && !/\s$/.test(before) ? " " : "";
    const next = `${before}${pad}@${name} ${text.slice(caret)}`;
    onText(next);
    closePicker();
    const at = caret + pad.length + name.length + 2;
    window.requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at, at);
    });
  }
  const options = query
    ? all.filter((m) => m.name.toLowerCase().includes(query.text.toLowerCase())).slice(0, 6)
    : [];

  useEffect(() => {
    if (phase !== "typing") return;
    // The map shows a card only once it's measured: keep trying briefly.
    const focus = () => {
      const el = input.current;
      if (!el || document.activeElement === el) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    };
    focus();
    const timers = [60, 200, 400].map((ms) => window.setTimeout(focus, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [phase]);
  useEffect(() => {
    if (phase !== "working") return;
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 500);
    return () => {
      window.clearInterval(timer);
      setSeconds(0);
    };
  }, [phase]);
  // Grow with the words, like a card does.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  function findQuery(value: string, caret: number) {
    const match = value.slice(0, caret).match(/(?:^|\s)@([^@\n]{0,40})$/);
    setQuery(match ? { text: match[1], start: caret - match[1].length - 1 } : null);
    setActive(0);
  }
  function choose(m: Mention) {
    const el = input.current;
    if (!el || !query) return;
    const caret = el.selectionStart ?? text.length;
    const next = `${text.slice(0, query.start)}@${m.name} ${text.slice(caret)}`;
    onText(next);
    setQuery(null);
    const at = query.start + m.name.length + 2;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(at, at);
    });
  }

  const working = phase === "working";
  return (
    <div
      ref={card}
      className="describe-step-card nodrag nopan nowheel"
      data-phase={phase}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          if (picker) closePicker();
          else if (query) setQuery(null);
          else onCancel();
        }
      }}
    >
      <div className="describe-step-head">
        <span className="describe-step-code">new</span>
        <span className={working ? "is-working" : undefined}>
          {working ? "Working out the step…" : phase === "error" ? "Couldn't make the step" : "Describe the step"}
        </span>
      </div>
      <textarea
        ref={input}
        rows={1}
        aria-label="Describe the step"
        placeholder="What happens here? Use @ to mention objects, tools, people etc."
        value={text}
        readOnly={working}
        onChange={(e) => {
          onText(e.target.value);
          findQuery(e.target.value, e.target.selectionStart ?? e.target.value.length);
        }}
        onKeyDown={(e) => {
          if (options.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            setActive((i) => (i + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
            return;
          }
          if (options.length && (e.key === "Enter" || e.key === "Tab")) {
            e.preventDefault();
            choose(options[active]);
            return;
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (!text.trim() || working) return;
            if (ai === null) onPlaceEmpty();
            else onSubmit();
          }
        }}
        onBlur={() => window.setTimeout(() => setQuery(null), 120)}
      />
      {options.length > 0 && (
        <ul className="describe-step-mentions" role="listbox" aria-label="Mention">
          {options.map((m, i) => (
            <li
              key={m.key}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(m);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span>{m.name}</span>
              <small>{m.kind}</small>
            </li>
          ))}
        </ul>
      )}
      {phase === "typing" && (
        <div className="describe-step-add">
          <span className="add-row-label">Add</span>
          {ADD_BUTTONS.map((b) => (
            <button
              key={b.kind}
              type="button"
              className="add-row-button"
              aria-pressed={picker?.kind === b.kind}
              onClick={() => {
                if (picker?.kind === b.kind) return closePicker();
                setPicker(b);
                setPickQuery("");
                setAdding(false);
              }}
            >
              {b.icon}
              {b.label}
            </button>
          ))}
          {picker && (
            <div className="describe-step-picker card-menu" role="dialog" aria-label={`Add ${picker.label.toLowerCase()}`}>
              {adding ? (
                <AddForm
                  kind={picker.kind}
                  initialName={pickQuery.trim()}
                  initialArea={defaultArea()}
                  onBack={() => setAdding(false)}
                  onSave={async (fields) => {
                    const made = await addToWorkmap(picker.kind, fields);
                    onFolderChanged?.(made.before, made.after);
                    setAdded((n) => n + 1);
                    mention(fields.name);
                  }}
                />
              ) : (
                <>
                  <label className="card-menu-search">
                    <Search aria-hidden="true" />
                    <input
                      autoFocus
                      placeholder={`Find ${picker.kind === "object" || picker.kind === "area" ? "an" : "a"} ${picker.label.toLowerCase()}…`}
                      value={pickQuery}
                      onChange={(e) => setPickQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (picks[0]) mention(picks[0].name);
                          else if (pickQuery.trim()) setAdding(true);
                        }
                      }}
                    />
                  </label>
                  {picks.length > 0 && <div className="card-menu-section">In this Workmap</div>}
                  {picks.map((m) => (
                    <button key={m.key} type="button" className="card-menu-item" onClick={() => mention(m.name)}>
                      <span className="card-menu-label">{m.name}</span>
                      <span className="card-menu-detail">
                        {m.steps ? `${m.steps} step${m.steps === 1 ? "" : "s"}` : m.kind === "Skill" ? "skill" : ""}
                      </span>
                    </button>
                  ))}
                  {!picks.length && !pickQuery.trim() && (
                    <p className="card-menu-empty">No {picker.label.toLowerCase()}s in this Workmap yet.</p>
                  )}
                  <div className="card-menu-divider" />
                  <button type="button" className="card-menu-item add-suggestion" onClick={() => setAdding(true)}>
                    <span className="card-menu-icon">
                      <Plus aria-hidden="true" />
                    </span>
                    <span className="card-menu-label">
                      {pickQuery.trim() ? `New ${picker.label.toLowerCase()} “${pickQuery.trim()}”` : `New ${picker.label.toLowerCase()}`}
                    </span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {working && (
        <div className="describe-step-skeleton" aria-hidden="true">
          <i />
          <i />
        </div>
      )}
      {phase === "error" && (
        <div className="describe-step-error" role="alert">
          <p>{error}</p>
          <div>
            <button type="button" onClick={onPlaceEmpty}>
              Place it unfinished
            </button>
            <button type="button" className="is-primary" onClick={onSubmit}>
              Try again
            </button>
          </div>
        </div>
      )}
      <div className="describe-step-foot">
        <span className="describe-step-ai" data-ai={ai ? "on" : "off"}>
          {working ? <Loader2 className="spin" size={11} aria-hidden="true" /> : <i aria-hidden="true" />}
          {ai === undefined ? "Checking for AI…" : ai === null ? "No AI connected" : working ? `${ai} · ${seconds}s` : ai}
        </span>
        <span className="describe-step-keys">
          {working ? (
            <>
              <kbd>Esc</kbd> stop
            </>
          ) : (
            <>
              <kbd>↵</kbd> {ai === null ? "add unfinished" : "create"} <kbd>Esc</kbd> cancel
            </>
          )}
        </span>
      </div>
    </div>
  );
}

/** Under new steps until they're kept: new statuses, and Reword, Undo,
 * Keep. */
export function NewStepBar({
  states,
  onReword,
  onUndo,
  onKeep,
}: {
  states: string[];
  onReword: () => void;
  onUndo: () => void;
  onKeep: () => void;
}) {
  return (
    <div className="new-step-bar nodrag nopan">
      {states.length > 0 && (
        <>
          <span className="new-step-tag">{states.length > 1 ? "NEW STATUSES" : "NEW STATUS"}</span>
          <span className="new-step-states">{states.join(", ")}</span>
        </>
      )}
      <span className="new-step-actions">
        <button type="button" onClick={onReword}>
          Reword
        </button>
        <button type="button" onClick={onUndo}>
          Undo
        </button>
        <button type="button" className="is-primary" onClick={onKeep}>
          Keep
        </button>
      </span>
    </div>
  );
}
