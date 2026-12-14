// New process wizard (Paper: "Workmap · new process wizard").
//
// Wide, then deep, then check: name it, say how it starts and ends, list
// the big steps (each an action or a process of its own), then draw the
// splits and waits straight on the map. After that, who does each action,
// what happens in it, and a last look before saving one process file.
//
// The map on the right is the real process map. While the steps are being
// typed it's rebuilt from the list; from "Splits & waits" on it holds the
// draft, and every later answer changes the map itself.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Circle,
  Clock,
  Diamond,
  GitBranch,
  GripVertical,
  MessageSquare,
  Play,
  Plus,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import brain, { companyId } from "../../lib/brain";
import { Button } from "@/components/ui/button";
import { ProcessLifecycle } from "../processes/ProcessLifecycle";
import { exampleMap } from "../processes/example-map";
import type { Process } from "../processes/process-data";
import type {
  Lifecycle,
  LifecycleTransition,
} from "../processes/lifecycle-types";
import { slugId } from "../processes/process-details-model";
import { referenceText } from "../../lib/entity-references.mjs";
import { withPromptFiles } from "../processes/prompt-files.mjs";
import {
  AI_APPS,
  finishParts,
  isFinished,
  isReview,
  readiness,
  removeReview,
  reviewOf,
  setWho,
  whoOf,
} from "../processes/step-model.mjs";
import {
  REVIEW_ROOM,
  actionsOf,
  buildLifecycle,
  emptyDraft,
  lineId,
  linesOf,
  mentionsIn,
  patchStep,
  listFromMap,
  mergeLifecycle,
  processesOf,
  relink,
  shiftAfter,
  withReview,
  soundsBig,
  summaryOf,
  type StepLine,
  type WizardDraft,
} from "./wizard-model.mjs";
import "./wizard.css";

const STAGES = [
  "Name",
  "Start & finish",
  "Steps",
  "Splits & waits",
  "Who",
  "Details",
  "Review",
] as const;
const SPLITS = 3;

type Confidence = "clear" | "rough" | "guess";

const objects = (
  brain.objects as unknown as { id: string; title?: string; name?: string }[]
).map((o) => ({ id: o.id, title: o.title ?? o.name ?? o.id }));

/** Opened from "Add a process" on another map: the new process goes there. */
function intoFromLink() {
  const query = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
  const parent = brain.processes.find((p) => p.id === query.get("into"));
  if (!parent) return null;
  const root = parent.lifecycle?.containers.find((c) => !c.parent);
  return {
    parent,
    container: query.get("in") || root?.id || "",
    position: { x: Number(query.get("x")) || 0, y: Number(query.get("y")) || 0 },
  };
}

export function ProcessWizard() {
  const [into] = useState(intoFromLink);
  const [stage, setStage] = useState(0);
  const [draft, setDraft] = useState<WizardDraft>(() => ({
    ...emptyDraft(),
    group: into?.parent.group ?? null,
    steps: [newLine(), newLine(), newLine()],
  }));
  // The map is the draft. The list, the answers and the map all change it:
  // the list by rebuilding it (keeping what's been done on the map), the
  // later stages directly, and the map by itself.
  const [model, setModel] = useState<Lifecycle>(() => buildLifecycle(draft));
  const [mapVersion, setMapVersion] = useState(0);
  const modelRef = useRef(model);
  const draftRef = useRef(draft);
  const fromMap = useRef(false);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  const [detail, setDetail] = useState(0);
  const [confidence, setConfidence] = useState<Record<string, Confidence>>({});
  const [talk, setTalk] = useState(false);
  // Human or AI chosen before anyone is named: the file only knows once a
  // person, area or AI is picked.
  const [picked, setPicked] = useState<Record<string, "human" | "ai">>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // The map follows typing after a short pause, so it isn't redrawn on
  // every key. A change that came from the map is already on it.
  useEffect(() => {
    if (fromMap.current) {
      fromMap.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const next = mergeLifecycle(modelRef.current, buildLifecycle(draft));
      modelRef.current = next;
      setModel(next);
      setMapVersion((v) => v + 1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [draft]);

  const set: SetDraft = (patch) =>
    setDraft((d) => ({
      ...d,
      ...(typeof patch === "function" ? patch(d) : patch),
    }));
  // A change made here, not on the map: redraw the map from it.
  const change = (next: Lifecycle) => {
    modelRef.current = next;
    setModel(next);
    setMapVersion((v) => v + 1);
  };
  // A change made on the map. Steps renamed or deleted there change the
  // list too.
  const onMapChange = useCallback((next: Lifecycle) => {
    const before = modelRef.current;
    if (next === before) return;
    modelRef.current = next;
    setModel(next);
    const list = listFromMap(draftRef.current, before, next);
    if (list !== draftRef.current) {
      fromMap.current = true;
      draftRef.current = list;
      setDraft(list);
    }
  }, []);

  function go(next: number) {
    setError("");
    setStage(Math.max(0, Math.min(STAGES.length - 1, next)));
  }

  const process = useMemo(
    () =>
      ({
        ...exampleMap,
        id: "new-process",
        example: false,
        title: draft.title.trim() || "New process",
        summary: summaryOf(draft),
        group: draft.group,
        purpose: "",
        lifecycle: model,
      }) as unknown as Process,
    // The map reads the process once when it mounts; mapVersion remounts it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mapVersion],
  );

  async function save() {
    const final = model;
    const title = draft.title.trim();
    if (!title) {
      setStage(0);
      return setError("Give the process a name first.");
    }
    setSaving(true);
    setError("");
    const id = slugId(
      title,
      brain.processes.map((p) => p.id),
    );
    // What each step does, and the rules a decision's AI follows, are saved
    // as their own files next to the process.
    const prompted = withPromptFiles(id, final);
    const guesses = actionsOf(final).filter(
      (t) => confidence[t.id] === "guess",
    );
    try {
      const response = await fetch("/api/brain/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: companyId,
          revision: brain.revision,
          kind: "process",
          mode: "create",
          id,
          fields: {
            title,
            summary: summaryOf(draft),
            trigger: { kind: "manual", description: draft.trigger.trim() },
            group: draft.group,
            process_role: "process",
            lifecycle: prompted.lifecycle,
            open_questions: guesses.map((t, i) => ({
              id: `confirm-${i + 1}`,
              question: `Is this how “${t.title}” really works?`,
              for: null,
              answer: "",
              answered_at: null,
            })),
          },
          files: prompted.files,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Could not save the process.");
      const saved = result.id ?? id;
      if (into) {
        // Put the new process on the map it was added from, where it was
        // asked for, then go back to that map.
        const lifecycle = {
          ...into.parent.lifecycle!,
          containers: into.parent.lifecycle!.containers.map((c) => {
            const next = { ...c };
            delete next.issues;
            return c.id === into.container
              ? {
                  ...next,
                  references: [
                    ...(c.references ?? []),
                    { id: `ref-${saved}`, process: saved, position: into.position },
                  ],
                }
              : next;
          }),
        };
        const placed = await fetch("/api/brain/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            company: companyId,
            revision: result.revision,
            kind: "process",
            mode: "edit",
            id: into.parent.id,
            fields: { lifecycle },
          }),
        });
        if (!placed.ok)
          throw new Error(
            (await placed.json()).error ??
              `Saved “${title}”, but couldn't put it on ${into.parent.title}.`,
          );
        window.location.hash = `/processes/${into.parent.id}?in=${encodeURIComponent(into.container)}`;
        window.location.reload();
        return;
      }
      // Straight onto the process's map, to keep editing there.
      window.location.hash = `/processes/${saved}`;
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  const last = stage === STAGES.length - 1;
  return (
    <section className="wiz" aria-label="New process">
      <header className="wiz-top">
        <a
          className="wiz-close"
          href={into ? `#/processes/${into.parent.id}` : "#/processes"}
          aria-label="Close"
        >
          <X size={16} />
          <span>
            New process
            {into && <em> in {referenceText(into.parent.title)}</em>}
          </span>
        </a>
        <nav className="wiz-progress" aria-label="Steps">
          {STAGES.map((label, i) => (
            <button
              key={label}
              type="button"
              data-state={i === stage ? "current" : i < stage ? "done" : "next"}
              onClick={() => go(i)}
            >
              {i + 1} {label}
            </button>
          ))}
        </nav>
        <div className="wiz-talk-wrap">
          <button
            type="button"
            className="wiz-talk"
            onClick={() => setTalk((v) => !v)}
            aria-expanded={talk}
          >
            <MessageSquare size={14} />
            Describe it to Claude
          </button>
          {talk && (
            <div className="wiz-talk-panel" role="dialog">
              <strong>Rather talk it through?</strong>
              <p>
                In Claude Code, open this folder and say:
              </p>
              <code>
                Map our “{draft.title.trim() || "…"}” process with Workmap
              </code>
              <p>
                Claude asks you about it and fills in these steps. You check
                each one here. (Coming soon: it fills this wizard directly.)
              </p>
            </div>
          )}
        </div>
      </header>
      <div className="wiz-body">
        <div
          className={`wiz-form${stage === SPLITS ? " is-narrow" : ""}`}
        >
          <div className="wiz-eyebrow">
            Step {stage + 1} of {STAGES.length}
            {stage === SPLITS && " · optional"}
          </div>
          {stage === 0 && <NameStage draft={draft} set={set} />}
          {stage === 1 && <EndsStage draft={draft} set={set} />}
          {stage === 2 && (
            <StepsStage draft={draft} set={set} />
          )}
          {stage === SPLITS && <SplitsStage />}
          {stage === 4 && (
            <WhoStage
              model={model}
              change={change}
              picked={picked}
              setPicked={setPicked}
              defaultHuman={draft.group ?? brain.people[0]?.id ?? null}
            />
          )}
          {stage === 5 && (
            <DetailsStage
              key={detail}
              model={model}
              index={detail}
              setIndex={setDetail}
              change={change}
            />
          )}
          {stage === 6 && (
            <ReviewStage
              model={model}
              confidence={confidence}
              setConfidence={setConfidence}
              finish={(id) => {
                const i = actionsOf(model).findIndex((t) => t.id === id);
                if (i >= 0) {
                  setDetail(i);
                  setStage(5);
                }
              }}
            />
          )}
          {error && (
            <p className="wiz-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div
          className={`wiz-map${stage === SPLITS ? " is-editing" : ""}`}
        >
          <div className="wiz-map-label">
            <i
              style={{
                background:
                  brain.groups.find((g) => g.id === draft.group)?.color ??
                  "#c4c9d0",
              }}
            />
            <strong>{draft.title.trim() || "New process"}</strong>
            <span>
              {stage === SPLITS
                ? "· drag, connect and add on the map"
                : "· builds as you go · edit it any time"}
            </span>
          </div>
          <ProcessLifecycle
            key={mapVersion}
            process={process}
            onOpenStep={() => undefined}
            embedded={{ onChange: onMapChange }}
          />
        </div>
      </div>
      <footer className="wiz-foot">
        <Button
          variant="outline"
          disabled={stage === 0}
          onClick={() => go(stage - 1)}
        >
          <ArrowLeft size={15} />
          Back
        </Button>
        <span className="wiz-foot-gap" />
        {!last && (
          <Button variant="ghost" onClick={() => go(stage + 1)}>
            {stage === SPLITS ? "Skip · keep it a straight line" : "Skip · Do this later"}
          </Button>
        )}
        {last ? (
          <Button disabled={saving} onClick={() => void save()}>
            {saving
              ? "Saving…"
              : into
                ? `Done · back to ${referenceText(into.parent.title)}`
                : "Done · open the map"}
            <ArrowRight size={15} />
          </Button>
        ) : (
          <Button onClick={() => go(stage + 1)}>
            Next
            <ArrowRight size={15} />
          </Button>
        )}
      </footer>
    </section>
  );
}

type SetDraft = (
  patch: Partial<WizardDraft> | ((draft: WizardDraft) => Partial<WizardDraft>),
) => void;

function newLine(): StepLine {
  return { id: lineId(), title: "", kind: "action" };
}

function Question({ title, help }: { title: string; help: string }) {
  return (
    <div className="wiz-question">
      <h1>{title}</h1>
      <p>{help}</p>
    </div>
  );
}

function NameStage({
  draft,
  set,
}: {
  draft: WizardDraft;
  set: SetDraft;
}) {
  const slug = slugId(draft.title || "new-process", []);
  return (
    <>
      <Question
        title="What are you mapping?"
        help="Name the process the way you'd say it out loud."
      />
      <label className="wiz-field">
        <span>Name</span>
        <input
          autoFocus
          value={draft.title}
          placeholder="Handle a new job"
          onChange={(e) => set({ title: e.target.value })}
        />
        <small className="wiz-mono">processes/{slug}/process.md</small>
      </label>
      {brain.groups.length > 0 && (
        <div className="wiz-field">
          <span>Area</span>
          <div className="wiz-chips">
            {brain.groups.map((g) => (
              <button
                key={g.id}
                type="button"
                className="wiz-chip"
                aria-pressed={draft.group === g.id}
                onClick={() =>
                  set({ group: draft.group === g.id ? null : g.id })
                }
              >
                <i style={{ background: g.color }} />
                {g.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="wiz-field">
        <span>
          Who will follow this map? <em>Optional</em>
        </span>
        <div className="wiz-chips">
          {(
            [
              ["me", "Just me"],
              ["team", "My team"],
              ["agent", "An agent"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="wiz-chip"
              aria-pressed={draft.audience === value}
              onClick={() => set({ audience: value })}
            >
              {label}
            </button>
          ))}
        </div>
        <small>Sets how much detail we ask for. An agent needs the most.</small>
      </div>
    </>
  );
}

function EndsStage({
  draft,
  set,
}: {
  draft: WizardDraft;
  set: SetDraft;
}) {
  return (
    <>
      <Question
        title="How does it start, and how does it end?"
        help="Knowing both ends makes the middle easy to describe."
      />
      <label className="wiz-field">
        <span>
          <Play size={13} /> What kicks it off?
        </span>
        <input
          autoFocus
          value={draft.trigger}
          placeholder="Customer gets in touch"
          onChange={(e) => set({ trigger: e.target.value })}
        />
        <small>Like: An email arrives · Every Monday · A deal is won</small>
      </label>
      <label className="wiz-field">
        <span>
          <Check size={13} /> What does done look like?
        </span>
        <input
          value={draft.done}
          placeholder="Paid"
          onChange={(e) => set({ done: e.target.value })}
        />
      </label>
      <label className="wiz-field">
        <span>
          Can it stop early? <em>Optional</em>
        </span>
        <input
          value={draft.stopped}
          placeholder="Job turned down"
          onChange={(e) => set({ stopped: e.target.value })}
        />
      </label>
    </>
  );
}

function StepsStage({
  draft,
  set,
}: {
  draft: WizardDraft;
  set: SetDraft;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  // Focus a line once it's on screen.
  const setFocusNext = (i: number) =>
    window.setTimeout(() => refs.current[i]?.focus(), 0);
  const steps = draft.steps;
  const update = (i: number, patch: Partial<StepLine>) =>
    set((d) => ({
      steps: d.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)),
    }));
  const insert = (i: number) => {
    set({
      steps: [...steps.slice(0, i + 1), newLine(), ...steps.slice(i + 1)],
    });
    setFocusNext(i + 1);
  };
  return (
    <>
      <Question
        title="What are the big steps?"
        help="One line each, verb first. If a line has steps of its own, make it a process."
      />
      <div className="wiz-end">
        <Play size={13} />
        {draft.trigger.trim() || "It starts"}
      </div>
      <ol className="wiz-steps">
        {steps.map((step, i) => (
          <li
            key={step.id}
            className="wiz-step"
            data-dragging={drag === i || undefined}
            draggable
            onDragStart={() => setDrag(i)}
            onDragEnd={() => setDrag(null)}
            onDragOver={(e) => {
              e.preventDefault();
              if (drag === null || drag === i) return;
              const next = [...steps];
              const [moved] = next.splice(drag, 1);
              next.splice(i, 0, moved);
              set({ steps: next });
              setDrag(i);
            }}
          >
            <div className="wiz-step-row">
              <GripVertical size={14} className="wiz-grip" aria-hidden="true" />
              <span className="wiz-step-n">{i + 1}</span>
              <input
                ref={(el) => {
                  refs.current[i] = el;
                }}
                value={step.title}
                placeholder={
                  ["Quote the job", "Book it in", "Do the work", "Send the invoice"][
                    i
                  ] ?? "Next step"
                }
                aria-label={`Step ${i + 1}`}
                onChange={(e) => update(i, { title: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    insert(i);
                  }
                  if (
                    e.key === "Backspace" &&
                    !step.title &&
                    steps.length > 1
                  ) {
                    e.preventDefault();
                    set({ steps: steps.filter((_, j) => j !== i) });
                    setFocusNext(Math.max(0, i - 1));
                  }
                }}
                onPaste={(e) => {
                  const lines = linesOf(e.clipboardData.getData("text"));
                  if (lines.length < 2) return;
                  e.preventDefault();
                  set({
                    steps: [
                      ...steps.slice(0, i),
                      ...lines.map((title) => ({ ...newLine(), title })),
                      ...steps.slice(i + 1),
                    ],
                  });
                }}
              />
              <div className="wiz-kind" role="radiogroup" aria-label="Kind">
                <button
                  type="button"
                  role="radio"
                  aria-checked={step.kind === "action"}
                  onClick={() => update(i, { kind: "action" })}
                >
                  <ArrowRight size={12} />
                  Action
                </button>
                <button
                  type="button"
                  role="radio"
                  data-kind="process"
                  aria-checked={step.kind === "process"}
                  onClick={() => update(i, { kind: "process" })}
                >
                  <Workflow size={12} />
                  Process
                </button>
              </div>
              <button
                type="button"
                className="wiz-icon"
                aria-label="Remove step"
                onClick={() => set({ steps: steps.filter((_, j) => j !== i) })}
              >
                <Trash2 size={13} />
              </button>
            </div>
            {step.kind === "action" && soundsBig(step.title) && (
              <div className="wiz-suggest">
                <Workflow size={12} />
                <span>Sounds like it has steps of its own.</span>
                <button
                  type="button"
                  onClick={() => update(i, { kind: "process" })}
                >
                  Make it a process
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="wiz-steps-foot">
        <button type="button" onClick={() => insert(steps.length - 1)}>
          <Plus size={14} /> Add a step
        </button>
        <small>Enter for a new line · paste a list</small>
      </div>
      <div className="wiz-end">
        <Check size={13} />
        {[draft.done, draft.stopped]
          .map((x) => x.trim())
          .filter(Boolean)
          .join(" · ") || "Done"}
      </div>
      <div className="wiz-legend">
        <span>
          <i data-kind="process" /> <strong>Process</strong> · has its own map,
          mapped later
        </span>
        <span>
          <i /> <strong>Action</strong> · one piece of work
        </span>
      </div>
    </>
  );
}

const PIECES = [
  {
    kind: "decision",
    icon: Diamond,
    tone: "decision",
    title: "Decision",
    help: "It goes one way or another",
  },
  {
    kind: "state",
    icon: Clock,
    tone: "state",
    title: "Wait",
    help: "Work sits until someone replies",
  },
  {
    kind: "subprocess",
    icon: Workflow,
    tone: "process",
    title: "Process",
    help: "A process with its own map",
  },
  {
    kind: "action",
    icon: ArrowRight,
    tone: "action",
    title: "Action",
    help: "One piece of work",
  },
] as const;

function SplitsStage() {
  return (
    <>
      <Question
        title="Add splits and waits"
        help="Draw them on the map. Drag a piece on, then join it up from its edges."
      />
      <div className="wiz-pieces">
        <span className="wiz-label">Drag onto the map</span>
        {PIECES.map((p) => (
          <div
            key={p.kind}
            className="wiz-piece"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("application/workmap-element", p.kind);
              e.dataTransfer.effectAllowed = "copy";
            }}
          >
            <span className="wiz-piece-tile" data-tone={p.tone}>
              <p.icon size={14} />
            </span>
            <span>
              <strong>{p.title}</strong>
              <small>{p.help}</small>
            </span>
          </div>
        ))}
      </div>
      <div className="wiz-hint">
        <span className="wiz-label">On the map</span>
        <p>Click a card to rename it or say more.</p>
        <p>Drag from a card's edge to another card to join them.</p>
        <p>A decision's answers each get a dot: drag it to where that answer leads.</p>
      </div>
      <div className="wiz-hint">
        <span className="wiz-label">Not sure? Ask yourself</span>
        <p>Does it ever go a different way?</p>
        <p>Does it ever sit waiting on someone?</p>
      </div>
    </>
  );
}

const humans = () => [
  ...brain.people.map((p) => ({ id: p.id, title: p.title })),
  ...brain.groups.map((g) => ({ id: g.id, title: `${g.name} (area)` })),
];
const ais = () => [
  ...brain.agents.map((a) => ({ id: a.id, title: a.title, kind: "agent" })),
  ...AI_APPS.map((name) => ({ id: name, title: name, kind: "app" })),
];

function WhoStage({
  model,
  change,
  picked,
  setPicked,
  defaultHuman,
}: {
  model: Lifecycle;
  change: (next: Lifecycle) => void;
  picked: Record<string, "human" | "ai">;
  setPicked: (next: Record<string, "human" | "ai">) => void;
  /** Who a step goes to when Human is chosen: the process's area. */
  defaultHuman: string | null;
}) {
  const root = model.containers.find((c) => !c.parent)!;
  const actions = actionsOf(model);
  function toggleReview(step: LifecycleTransition) {
    const review = reviewOf(root.transitions, step.id);
    const at = step.position ?? { x: 0, y: 0 };
    if (review) {
      const next = {
        ...model,
        containers: model.containers.map((c) =>
          c === root
            ? { ...c, transitions: removeReview(c.transitions, review.id) }
            : c,
        ),
      };
      change(
        shiftAfter(
          relink(next, `transition:${review.id}`, `transition:${step.id}`),
          at,
          -REVIEW_ROOM,
        ),
      );
      return;
    }
    change(withReview(model, step.id));
  }
  return (
    <>
      <Question
        title="Who does each step?"
        help="A person, an area, or an AI. Switch on Review if someone should check it."
      />
      {actions.length === 0 ? (
        <p className="wiz-empty">
          No actions yet. Add some on the Steps page, or on the map.
        </p>
      ) : (
        <div className="wiz-table">
          <div className="wiz-table-head">
            <span>Action</span>
            <span>Who</span>
            <span>Which</span>
            <span>Review</span>
          </div>
          {actions.map((t) => {
            const who = whoOf(t) ?? picked[t.id] ?? null;
            const options = who === "ai" ? ais() : humans();
            const value =
              who === "ai" ? (t.agent ?? t.ai ?? "") : who ? (t.by ?? "") : "";
            return (
              <div className="wiz-table-row" key={t.id}>
                <strong>{t.title}</strong>
                <div className="wiz-seg">
                  <button
                    type="button"
                    aria-pressed={who === "human"}
                    data-tone="human"
                    onClick={() => {
                      setPicked({ ...picked, [t.id]: "human" });
                      change(
                        patchStep(model, t.id, (s) =>
                          setWho(s, "human", s.by ?? defaultHuman),
                        ),
                      );
                    }}
                  >
                    Human
                  </button>
                  <button
                    type="button"
                    aria-pressed={who === "ai"}
                    data-tone="ai"
                    onClick={() => {
                      setPicked({ ...picked, [t.id]: "ai" });
                      change(patchStep(model, t.id, (s) => setWho(s, "ai")));
                    }}
                  >
                    AI
                  </button>
                </div>
                <select
                  disabled={!who}
                  value={value}
                  aria-label={`Who does ${t.title}`}
                  onChange={(e) => {
                    if (!who) return;
                    const ai = ais().find((a) => a.id === e.target.value);
                    change(
                      patchStep(model, t.id, (s) =>
                        setWho(
                          s,
                          who,
                          e.target.value || null,
                          who === "ai" && ai?.kind === "app" ? "app" : "agent",
                        ),
                      ),
                    );
                  }}
                >
                  <option value="">{who ? "Choose…" : "Not set yet"}</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="wiz-switch"
                  role="switch"
                  aria-checked={!!reviewOf(root.transitions, t.id)}
                  aria-label={`Review ${t.title}`}
                  onClick={() => toggleReview(t)}
                >
                  <span />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <Tally model={model} />
    </>
  );
}

function Tally({ model }: { model: Lifecycle }) {
  const all = model.containers.find((c) => !c.parent)?.transitions ?? [];
  const count = (f: (t: LifecycleTransition) => boolean) => all.filter(f).length;
  return (
    <div className="wiz-tally">
      <span>
        <i data-tone="human" /> Human · {count((t) => !isReview(t) && whoOf(t) === "human")}
      </span>
      <span>
        <i data-tone="ai" /> AI · {count((t) => !isReview(t) && whoOf(t) === "ai")}
      </span>
      <span>
        <i data-tone="review" /> Review · {count(isReview)}
      </span>
      <span>
        <i /> Not set · {count((t) => !isReview(t) && !whoOf(t))}
      </span>
    </div>
  );
}

function DetailsStage({
  model,
  index,
  setIndex,
  change,
}: {
  model: Lifecycle;
  index: number;
  setIndex: (i: number) => void;
  change: (next: Lifecycle) => void;
}) {
  const actions = actionsOf(model);
  const step = actions[Math.min(index, actions.length - 1)];
  const [text, setText] = useState(
    () => step?.description ?? (step?.instructions ?? []).join("\n"),
  );
  const committed = useRef(text);
  const commit = (value: string) => {
    if (!step || value === committed.current) return;
    committed.current = value;
    change(patchStep(model, step.id, { description: value }));
  };
  const latest = useRef(commit);
  useEffect(() => {
    latest.current = commit;
  });
  // Save what was typed after a pause, and when leaving the step.
  useEffect(() => {
    const timer = window.setTimeout(() => latest.current(text), 900);
    return () => window.clearTimeout(timer);
  }, [text]);
  if (!step)
    return (
      <>
        <Question title="Fill in each step" help="There are no actions to fill in." />
      </>
    );
  const tools = mentionsIn(text, brain.tools);
  const things = mentionsIn(text, objects);
  const parts = finishParts({ ...step, description: text });
  const move = (i: number) => {
    commit(text);
    setIndex(i);
  };
  const toggle = (field: "tools" | "inputs", id: string) => {
    commit(text);
    change(
      patchStep(model, step.id, (s) => {
        const list = s[field] ?? [];
        return {
          ...s,
          description: text,
          [field]: list.includes(id)
            ? list.filter((x) => x !== id)
            : [...list, id],
        };
      }),
    );
  };
  return (
    <>
      <div className="wiz-eyebrow wiz-eyebrow-sub">
        Action {index + 1} of {actions.length}
      </div>
      <Question
        title={step.title}
        help="What happens here? Describe it like you'd explain it to someone new."
      />
      <textarea
        className="wiz-answer"
        autoFocus
        rows={6}
        value={text}
        placeholder={"Helen opens the rate card and adds up labour and materials.\nAnything unusual she checks with the supplier."}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => commit(text)}
      />
      {(tools.length > 0 || things.length > 0) && (
        <div className="wiz-mentions">
          <span className="wiz-label">You mentioned</span>
          {tools.map((tool) => {
            const linked = (step.tools ?? []).includes(tool.id);
            return (
              <div className="wiz-mention" key={tool.id}>
                <strong>{tool.title}</strong>
                <small>· tool</small>
                <button type="button" onClick={() => toggle("tools", tool.id)}>
                  {linked ? "Linked ✓" : "Link it"}
                </button>
              </div>
            );
          })}
          {things.map((thing) => {
            const linked = (step.inputs ?? []).includes(thing.id);
            return (
              <div className="wiz-mention" key={thing.id}>
                <strong>{thing.title}</strong>
                <small>· object it uses</small>
                <button type="button" onClick={() => toggle("inputs", thing.id)}>
                  {linked ? "Linked ✓" : "Link it"}
                </button>
              </div>
            );
          })}
        </div>
      )}
      <div className="wiz-parts">
        <span className="wiz-label">This step needs</span>
        <div>
          {parts.map((p, i) => {
            const next = !p.done && parts.findIndex((x) => !x.done) === i;
            return (
              <span key={p.key} data-done={p.done || undefined} data-next={next || undefined}>
                {p.done ? <Check size={12} /> : <Circle size={11} />}
                {p.label}
              </span>
            );
          })}
        </div>
      </div>
      <div className="wiz-pager">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => move(index - 1)}
        >
          ‹ {actions[index - 1]?.title ?? "Previous"}
        </button>
        <span>
          {actions.map((t, i) => (
            <i
              key={t.id}
              data-done={isFinished(t) || undefined}
              data-current={i === index || undefined}
            />
          ))}
        </span>
        <button
          type="button"
          disabled={index >= actions.length - 1}
          onClick={() => move(index + 1)}
        >
          {actions[index + 1]?.title ?? "Next"} ›
        </button>
      </div>
    </>
  );
}

function ReviewStage({
  model,
  confidence,
  setConfidence,
  finish,
}: {
  model: Lifecycle;
  confidence: Record<string, Confidence>;
  setConfidence: (next: Record<string, Confidence>) => void;
  finish: (id: string) => void;
}) {
  const root = model.containers.find((c) => !c.parent)!;
  const steps = root.transitions;
  const { total, ready, toFinish } = readiness(steps);
  const guesses = Object.values(confidence).filter((c) => c === "guess").length;
  const children = processesOf(model);
  return (
    <>
      <Question
        title="Here's your process"
        help="Check each step. Mark any that are guesses: they're saved as questions to confirm."
      />
      <div className="wiz-score">
        <strong>
          {ready}
          <span> / {total}</span>
        </strong>
        <div>
          <b>steps ready</b>
          <small>
            {toFinish} to finish
            {guesses ? ` · ${guesses} ${guesses === 1 ? "is a guess" : "are guesses"}` : ""}
          </small>
        </div>
      </div>
      <div className="wiz-table wiz-confidence">
        <div className="wiz-table-head">
          <span />
          <span>Step</span>
          <span>How sure are we?</span>
        </div>
        {steps.map((t) => {
          const done = isFinished(t);
          const left = finishParts(t).find((p) => !p.done);
          return (
            <div
              className="wiz-table-row"
              key={t.id}
              data-guess={confidence[t.id] === "guess" || undefined}
            >
              {done ? <Check size={14} className="wiz-ok" /> : <Circle size={13} className="wiz-open" />}
              <span>
                <strong>{t.title}</strong>
                {!done && left && <small>To finish · {left.label.toLowerCase()}</small>}
              </span>
              {done ? (
                <div className="wiz-seg wiz-seg-quiet">
                  {(["clear", "rough", "guess"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={(confidence[t.id] ?? "clear") === c}
                      onClick={() => setConfidence({ ...confidence, [t.id]: c })}
                    >
                      {c[0].toUpperCase() + c.slice(1)}
                    </button>
                  ))}
                </div>
              ) : isReview(t) ? (
                <small className="wiz-muted">Finish it on the map</small>
              ) : (
                <button type="button" className="wiz-link" onClick={() => finish(t.id)}>
                  Finish now ›
                </button>
              )}
            </div>
          );
        })}
      </div>
      {children.length > 0 && (
        <div className="wiz-next">
          <span className="wiz-label">Processes to map next</span>
          {children.map((c) => (
            <span key={c.id}>
              <GitBranch size={13} />
              {c.title}
            </span>
          ))}
          <small>Open each one on the map after saving to map its steps.</small>
        </div>
      )}
      <div className="wiz-files">
        <span className="wiz-label">Save writes</span>
        <code>processes/{slugId(root.title, [])}/process.md</code>
      </div>
    </>
  );
}
