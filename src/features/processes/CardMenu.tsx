// Edit on the card (Paper: "Workmap · node codes & on-card editing", ⑦):
// clicking a chip on a step's card opens a small menu under it. Picking
// changes the map's draft straight away, like the step window does; the
// map's Save writes it to the file.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Bot,
  Box,
  Check,
  Copy,
  Lock,
  Search,
  SquarePen,
  User,
  Users,
} from "lucide-react";
import brain from "@/lib/brain";
import { logoSlug, ToolLogo } from "@/lib/tool-logo";
import { AI_APPS, setWho, whoOf } from "./step-model.mjs";
import type { LifecycleState, LifecycleTransition, ProcessContainer } from "./lifecycle-types";
import { AddForm, AddRow, AddSuggestions } from "./AddToWorkmap";
import { addStatusOption, addToWorkmap, defaultArea, type AddFields, type AddKind } from "./add-to-workmap";
import { objectColor } from "./NodeParts";
import { objectStates } from "./object-states";
import { initials } from "./StepStatus";

export type CardMenuField = "code" | "doer" | "owner" | "tools" | "in" | "out";
export type CardMenuOpen = {
  field: CardMenuField;
  stepId: string;
  anchor: { left: number; top: number; bottom: number };
};

const skills = () => brain.tools.filter((t) => t.resourceType === "skill");
const tools = () => brain.tools.filter((t) => t.resourceType !== "skill");

function Item({
  icon,
  label,
  detail,
  checked,
  box,
  tone,
  onClick,
}: {
  icon?: ReactNode;
  label: ReactNode;
  detail?: string;
  checked?: boolean;
  /** Tick boxes for lists where several can be picked. */
  box?: boolean;
  tone?: "danger" | "accent";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="card-menu-item"
      data-checked={checked || undefined}
      data-tone={tone}
      onClick={onClick}
    >
      {box && (
        <span className="card-menu-box" data-checked={checked || undefined}>
          {checked && <Check aria-hidden="true" />}
        </span>
      )}
      {icon && <span className="card-menu-icon">{icon}</span>}
      <span className="card-menu-label">{label}</span>
      {detail && <span className="card-menu-detail">{detail}</span>}
      {!box && checked && <Check className="card-menu-tick" aria-hidden="true" />}
    </button>
  );
}

const Section = ({ title }: { title: string }) => (
  <div className="card-menu-section">{title}</div>
);
const Divider = () => <div className="card-menu-divider" />;

const Avatar = ({ name }: { name: string }) => (
  <span className="node-avatar">{initials(name)}</span>
);
const AreaMark = ({ color }: { color?: string }) => (
  <span className="card-menu-area" style={{ background: color ?? "#7a848d" }} />
);
const ToolMark = ({ title }: { title: string }) => (
  <ToolLogo
    slug={logoSlug(title)}
    fallback={<span className="step-tool-letter">{title.charAt(0).toUpperCase()}</span>}
    size={14}
  />
);

export function CardMenu({
  open,
  container,
  code,
  onChange,
  onFolderChanged,
  onOpenWindow,
  onClose,
}: {
  open: CardMenuOpen;
  container: ProcessContainer;
  code?: string;
  /** The map's steps with the change made (and its statuses, when one
   * was added). */
  onChange: (steps: LifecycleTransition[], states?: LifecycleState[]) => void;
  /** A file was added to the folder: the map's draft can carry on from
   * the folder's new revision. */
  onFolderChanged?: (before: string, after: string) => void;
  /** "Open details": left out inside the step window itself. */
  onOpenWindow?: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  // Adding something new from the menu's Add row (Paper ⑩).
  const [adding, setAdding] = useState<{ kind: AddKind; name: string } | null>(null);
  const steps = container.transitions;
  const step = steps.find((t) => t.id === open.stepId);
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) onClose();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [onClose]);
  if (!step) return null;
  const change = (next: LifecycleTransition, close = true) => {
    onChange(steps.map((t) => (t.id === step.id ? next : t)));
    if (close) onClose();
  };
  const match = (text: string) =>
    !query.trim() || text.toLowerCase().includes(query.trim().toLowerCase());
  const search = (placeholder: string) => (
    <>
      <label className="card-menu-search">
        <Search aria-hidden="true" />
        <input
          autoFocus
          placeholder={placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {suggest}
    </>
  );
  const people = brain.people.filter((p) => match(p.title));
  const areas = brain.groups.filter((g) => match(g.name));
  const who = whoOf(step);
  let body: ReactNode = null;
  // What this menu can add, and how a new one is picked on the step.
  const review = steps.find((t) => t.review && t.after === step.id);
  const kinds: AddKind[] =
    open.field === "doer"
      ? who === "ai"
        ? ["agent", "skill", "tool"]
        : ["person", "area"]
      : open.field === "owner"
        ? ["area", "person"]
        : open.field === "tools"
          ? ["tool"]
          : open.field === "in"
            ? ["object"]
            : open.field === "out"
              ? ["state", "object"]
              : [];
  const pickNew = (kind: AddKind, id: string) => {
    if (open.field === "doer") {
      if (kind === "person" || kind === "area") change(setWho(step, "human", id));
      else if (kind === "agent") change(setWho(step, "ai", id, "agent"));
      else if (kind === "skill") change(setWho(step, "ai", id, "skill"));
      else change({ ...setWho(step, "ai", id, "skill"), tools: [...(step.tools ?? []), id] });
    } else if (open.field === "owner") change({ ...step, owner: id });
    else if (open.field === "tools") change({ ...step, tools: [...(step.tools ?? []), id] }, false);
    else if (open.field === "in") change({ ...step, inputs: [...(step.inputs ?? []), id] }, false);
    else if (open.field === "out") change({ ...step, outputs: [...(step.outputs ?? []), { object: id }] }, false);
  };
  // A new status the work moves to: on the map, and on the object's list
  // when its status is a fixed list.
  const addState = async (name: string) => {
    const target = review ?? step;
    const found = container.states.find(
      (s) => s.label.toLowerCase() === name.toLowerCase() || s.value.toLowerCase() === name.toLowerCase(),
    );
    let states = container.states;
    if (!found) {
      const listed = await addStatusOption(container.object, container.state_property, name);
      if (listed) onFolderChanged?.(listed.before, listed.after);
      const at = target.position;
      states = [
        ...states,
        {
          value: name,
          label: name,
          initial: false,
          terminal: false,
          ...(at ? { position: { x: at.x + 192, y: at.y + 48 } } : {}),
        },
      ];
    }
    const value = found?.value ?? name;
    onChange(
      steps.map((t) => (t.id === target.id ? { ...t, to: value } : t)),
      found ? undefined : states,
    );
    onClose();
  };
  const saveNew = (kind: AddKind) => async (fields: AddFields) => {
    if (kind === "state") return addState(fields.name);
    const added = await addToWorkmap(kind, fields);
    onFolderChanged?.(added.before, added.after);
    setAdding(null);
    setQuery("");
    pickNew(kind, added.id);
  };
  const startAdding = (kind: AddKind) => setAdding({ kind, name: query.trim() });
  // Typed a name that isn't there: offer to add it, top of the list.
  const exact = (name: string) => name.toLowerCase() === query.trim().toLowerCase();
  const known = [
    ...brain.people.map((p) => p.title),
    ...brain.groups.map((g) => g.name),
    ...brain.tools.map((t) => t.title),
    ...brain.objects.map((o) => o.name),
    ...brain.agents.map((a) => a.title),
    ...container.states.map((s) => s.label),
  ];
  const suggest =
    query.trim() && !known.some(exact) ? (
      <>
        <AddSuggestions query={query} kinds={kinds.filter((k) => k !== "state")} onAdd={startAdding} />
        <Divider />
      </>
    ) : null;

  if (open.field === "code") {
    body = (
      <>
        {code && (
          <Item
            icon={<Copy aria-hidden="true" />}
            label={
              <>
                Copy <code>{code}</code>
              </>
            }
            onClick={() => {
              void navigator.clipboard?.writeText(code);
              onClose();
            }}
          />
        )}
        {!step.review && (
          <>
            <Divider />
            <Section title="Who does it" />
            <Item
              icon={<User aria-hidden="true" />}
              label="Manual · a person"
              checked={who === "human"}
              onClick={() => change(setWho(step, "human", who === "human" ? step.by : null))}
            />
            <Item
              icon={<Bot aria-hidden="true" />}
              label="Automation · AI"
              checked={who === "ai"}
              onClick={() => change(who === "ai" ? step : setWho(step, "ai"))}
            />
          </>
        )}
        {onOpenWindow && (
          <>
            <Divider />
            <Item
              icon={<SquarePen aria-hidden="true" />}
              label="Open details"
              onClick={() => {
                onClose();
                onOpenWindow();
              }}
            />
          </>
        )}
      </>
    );
  }

  if (open.field === "doer") {
    const ai = who === "ai";
    body = (
      <>
        {search(ai ? "Agent, skill or app…" : "Person or area…")}
        {ai ? (
          <>
            {brain.agents.some((a) => match(a.title)) && <Section title="Agents" />}
            {brain.agents
              .filter((a) => match(a.title))
              .map((a) => (
                <Item
                  key={a.id}
                  icon={<Bot aria-hidden="true" />}
                  label={a.title}
                  checked={step.agent === a.id}
                  onClick={() => change(setWho(step, "ai", a.id, "agent"))}
                />
              ))}
            {skills().some((s) => match(s.title)) && <Section title="Skills" />}
            {skills()
              .filter((s) => match(s.title))
              .map((s) => (
                <Item
                  key={s.id}
                  icon={<Box aria-hidden="true" />}
                  label={s.title}
                  checked={step.ai === s.id}
                  onClick={() => change(setWho(step, "ai", s.id, "skill"))}
                />
              ))}
            {tools().some((t) => match(t.title)) && <Section title="Tools" />}
            {tools()
              .filter((t) => match(t.title))
              .map((t) => (
                <Item
                  key={t.id}
                  icon={<ToolMark title={t.title} />}
                  label={t.title}
                  checked={step.ai === t.id}
                  onClick={() => change(setWho(step, "ai", t.id, "skill"))}
                />
              ))}
            <Section title="AI apps" />
            {AI_APPS.filter(match).map((app) => (
              <Item
                key={app}
                icon={<ToolMark title={app} />}
                label={app}
                checked={step.ai === app}
                onClick={() => change(setWho(step, "ai", app, "app"))}
              />
            ))}
            <Divider />
            <Item
              tone="accent"
              icon={<User aria-hidden="true" />}
              label="Hand it back to a person"
              onClick={() => change(setWho(step, "human"), false)}
            />
          </>
        ) : (
          <>
            {people.length > 0 && <Section title="People" />}
            {people.map((p) => (
              <Item
                key={p.id}
                icon={<Avatar name={p.title} />}
                label={p.title}
                detail={p.role || undefined}
                checked={step.by === p.id}
                onClick={() => change(setWho(step, "human", p.id))}
              />
            ))}
            {areas.length > 0 && <Section title="Areas · anyone in" />}
            {areas.map((g) => (
              <Item
                key={g.id}
                icon={<AreaMark color={g.color} />}
                label={g.name}
                checked={step.by === g.id}
                onClick={() => change(setWho(step, "human", g.id))}
              />
            ))}
            {!step.review && (
              <>
                <Divider />
                <Item
                  tone="accent"
                  icon={<Bot aria-hidden="true" />}
                  label="Hand it to AI instead"
                  onClick={() => change(setWho(step, "ai"), false)}
                />
              </>
            )}
          </>
        )}
      </>
    );
  }

  if (open.field === "owner") {
    body = (
      <>
        {search("Area or person…")}
        {areas.length > 0 && <Section title="Areas" />}
        {areas.map((g) => (
          <Item
            key={g.id}
            icon={<AreaMark color={g.color} />}
            label={g.name}
            checked={step.owner === g.id}
            onClick={() => change({ ...step, owner: g.id })}
          />
        ))}
        {people.length > 0 && <Section title="People" />}
        {people.map((p) => (
          <Item
            key={p.id}
            icon={<Avatar name={p.title} />}
            label={p.title}
            detail={p.role || undefined}
            checked={step.owner === p.id}
            onClick={() => change({ ...step, owner: p.id })}
          />
        ))}
        {step.owner && (
          <>
            <Divider />
            <Item
              tone="danger"
              icon={<Users aria-hidden="true" />}
              label="No owner"
              onClick={() => change({ ...step, owner: null })}
            />
          </>
        )}
      </>
    );
  }

  if (open.field === "tools") {
    const on = new Set(step.tools ?? []);
    body = (
      <>
        {search("Find a tool…")}
        {tools()
          .filter((t) => match(t.title))
          .map((t) => (
            <Item
              key={t.id}
              box
              icon={<ToolMark title={t.title} />}
              label={t.title}
              checked={on.has(t.id)}
              onClick={() => {
                const next = on.has(t.id)
                  ? (step.tools ?? []).filter((id) => id !== t.id)
                  : [...(step.tools ?? []), t.id];
                change({ ...step, tools: next }, false);
              }}
            />
          ))}
        {!tools().length && <p className="card-menu-empty">No tools in this folder yet.</p>}
      </>
    );
  }

  if (open.field === "in") {
    const on = new Set(step.inputs ?? []);
    const object = brain.objects.find((o) => o.id === container.object);
    const from = container.states.find((s) => s.value === step.from)?.label;
    body = (
      <>
        {object && (
          <div className="card-menu-locked">
            <Lock aria-hidden="true" />
            <span>
              <strong>{object.name}</strong>
              {from ? ` at ${from}` : ""}: this Workmap's object, joined on the map
            </span>
          </div>
        )}
        {search("Another object it reads…")}
        {brain.objects
          .filter((o) => o.id !== container.object && match(o.name))
          .map((o) => (
            <Item
              key={o.id}
              box
              icon={<Box aria-hidden="true" style={{ color: objectColor(o.id) }} />}
              label={o.name}
              checked={on.has(o.id)}
              onClick={() => {
                const next = on.has(o.id)
                  ? (step.inputs ?? []).filter((id) => id !== o.id)
                  : [...(step.inputs ?? []), o.id];
                change({ ...step, inputs: next }, false);
              }}
            />
          ))}
      </>
    );
  }

  if (open.field === "out") {
    // With a review on, the object moves on when the review approves, so
    // the review's arrow is the one that changes.
    const review = steps.find((t) => t.review && t.after === step.id);
    const target = review ?? step;
    const object = brain.objects.find((o) => o.id === container.object);
    body = (
      <>
        {object && (
          <div className="card-menu-locked">
            <Lock aria-hidden="true" />
            <span>
              <strong>{object.name}</strong> is this Workmap's object
            </span>
          </div>
        )}
        <Section title="Moves it to" />
        {container.states.map((s) => (
          <Item
            key={s.value}
            icon={<span className="card-menu-state" data-end={s.terminal || undefined} />}
            label={s.label}
            detail={s.value === step.from ? "its In" : s.terminal ? "end" : undefined}
            checked={target.to === s.value}
            onClick={() => {
              onChange(steps.map((t) => (t.id === target.id ? { ...t, to: s.value } : t)));
              onClose();
            }}
          />
        ))}
        {!container.states.length && (
          <p className="card-menu-empty">Add a state to the map first.</p>
        )}
        <Divider />
        <Section title="Also makes or changes" />
        {search("Another object…")}
        {brain.objects
          .filter((o) => o.id !== container.object && match(o.name))
          .map((o) => {
            const out = (step.outputs ?? []).find((x) => x.object === o.id);
            const states = objectStates(o.id);
            const set = (state: string | null | undefined) =>
              change(
                {
                  ...step,
                  outputs:
                    state === undefined
                      ? (step.outputs ?? []).filter((x) => x.object !== o.id)
                      : [
                          ...(step.outputs ?? []).filter((x) => x.object !== o.id),
                          { object: o.id, ...(state ? { state } : {}) },
                        ],
                },
                false,
              );
            return (
              <div key={o.id} className="card-menu-group">
                <Item
                  box
                  icon={<Box aria-hidden="true" style={{ color: objectColor(o.id) }} />}
                  label={o.name}
                  checked={!!out}
                  onClick={() => set(out ? undefined : (states[0]?.value ?? null))}
                />
                {out && states.length > 0 && (
                  <div className="card-menu-states">
                    {states.map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        className="card-menu-state-chip"
                        data-checked={out.state === st.value || undefined}
                        onClick={() => set(st.value)}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
      </>
    );
  }

  if (adding)
    body = (
      <AddForm
        kind={adding.kind}
        initialName={adding.name}
        initialArea={defaultArea(step.by ?? step.owner)}
        onBack={() => setAdding(null)}
        onSave={saveNew(adding.kind)}
      />
    );
  else if (kinds.length)
    body = (
      <>
        {body}
        <AddRow kinds={kinds} onAdd={startAdding} />
      </>
    );

  return createPortal(
    <div
      ref={ref}
      className="card-menu"
      role="menu"
      style={{
        left: Math.min(open.anchor.left, window.innerWidth - 300),
        top: Math.min(open.anchor.bottom + 6, window.innerHeight - 120),
      }}
      onWheel={(e) => e.stopPropagation()}
    >
      {body}
    </div>,
    document.body,
  );
}
