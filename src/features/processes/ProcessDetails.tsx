// A workflow's details: what it's for, who's responsible, SIPOC, guidance and
// open questions. The same page reads and edits (each field in place, saved as
// you go) and creates a workflow (written when the person creates it).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Plus, X } from "lucide-react";
import brain, { companyId } from "@/lib/brain";
import { referenceText } from "@/lib/entity-references.mjs";
import { EntityChoose, EntityLink, entityName } from "../references/EntityLink";
import { SaveBar } from "../workspace/SaveBar";
import { EditableText } from "./EditableText";
import { ProcessIO } from "./ProcessIO";
import { ViewSwitch } from "./ViewSwitch";
import { AutomationScore } from "./StepStatus";
import { processSteps } from "./automation.mjs";
import { EntityPicker, pickerOptions } from "../references/EntityPicker";
import { openDefinitionEditor } from "../editor/DefinitionEditor";
import {
  answer,
  changedFields,
  createFields,
  dismiss,
  draftFrom,
  emptyDraft,
  openQuestions,
  slugId,
  type DetailsDraft,
} from "./process-details-model";
import "./process-details.css";

type Process = (typeof brain.processes)[number];
const today = () => new Date().toISOString().slice(0, 10);

export function ProcessDetails({
  id,
  embedded = false,
}: {
  id?: string;
  /** Shown in the sheet over the map: the map's switch is already on
   * screen, so the sheet offers "Back to map" instead. */
  embedded?: boolean;
}) {
  const process = id ? brain.processes.find((p) => p.id === id) : undefined;
  const creating = !id;
  const initial = useMemo(
    () => (process ? draftFrom(process) : emptyDraft()),
    [process],
  );
  const [draft, setDraft] = useState<DetailsDraft>(initial);
  // Editing saves as you go: each change is written to the file a moment
  // after it's made. Only a new workflow waits for "Create workflow".
  const [saved, setSaved] = useState<DetailsDraft>(initial);
  const [revision, setRevision] = useState(brain.revision);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState("");
  const [creatingNow, setCreatingNow] = useState(false);
  const inFlight = useRef(false);
  const wrote = useRef(false);
  const pending = JSON.stringify(draft) !== JSON.stringify(saved);
  const write = async (
    fields: Record<string, unknown>,
    mode: "edit" | "create",
    id: string,
    rev: string,
  ) => {
    const response = await fetch("/api/brain/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company: companyId,
        revision: rev,
        mode,
        kind: "process",
        id,
        fields,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not save.");
    return result as { revision: string };
  };
  async function flush(next = draft) {
    if (creating || inFlight.current) return;
    const fields = changedFields(next, saved);
    if (!Object.keys(fields).length) return;
    inFlight.current = true;
    setStatus("saving");
    try {
      const result = await write(fields, "edit", process!.id, revision);
      wrote.current = true;
      setRevision(result.revision);
      setSaved(next);
      setError("");
      setStatus("saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    } finally {
      inFlight.current = false;
    }
  }
  useEffect(() => {
    if (creating || !pending || inFlight.current) return;
    const timer = setTimeout(() => void flush(draft), 500);
    return () => clearTimeout(timer);
    // flush reads the latest draft, saved copy and revision it is given.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, saved, revision, creating]);
  const latest = useRef({ draft, flush });
  useEffect(() => {
    latest.current = { draft, flush };
  });
  useEffect(
    () => () => {
      if (creating) return;
      const { draft: last, flush: save } = latest.current;
      void save(last).then(() => {
        if (wrote.current) window.location.reload();
      });
    },
    [creating],
  );
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (
        (creating
          ? JSON.stringify(draft) !== JSON.stringify(initial)
          : pending) &&
        !creatingNow
      )
        event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [creating, draft, initial, pending, creatingNow]);
  if (id && !process)
    return (
      <section className="pd-page">
        <h1 className="pd-title">Workflow not found</h1>
        <a href="#/processes">Back to Workmaps</a>
      </section>
    );
  const set = (patch: Partial<DetailsDraft>) =>
    setDraft((d) => ({ ...d, ...patch }));
  // Back to the map where it was (the sub-process it showed).
  const where = window.location.hash.split("?")[1];
  const back = process
    ? `#/processes/${process.id}${where ? `?${where}` : ""}`
    : "#/processes";
  async function leave() {
    if (creating) {
      if (
        JSON.stringify(draft) !== JSON.stringify(initial) &&
        !window.confirm(
          "This workflow isn't created yet. Leave without creating it?",
        )
      )
        return;
      window.location.hash = back.slice(1);
      return;
    }
    if (pending) await flush();
    window.location.hash = back.slice(1);
    // Show the saved details everywhere else in the app.
    if (wrote.current) window.location.reload();
  }
  async function create() {
    if (!draft.title.trim()) return setError("Give the workflow a name.");
    setCreatingNow(true);
    setError("");
    const newId = slugId(
      draft.title,
      brain.processes.map((p) => p.id),
    );
    try {
      await write(createFields(draft), "create", newId, brain.revision);
      window.location.hash = `/processes/${newId}`;
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setCreatingNow(false);
    }
  }
  const questions = openQuestions(draft);
  return (
    <section
      className="pd-page"
      aria-label={creating ? "New workflow" : "Edit workflow"}
    >
      <header className="pd-header">
        {embedded && (
          <button
            type="button"
            className="pd-back-to-map"
            onClick={() => void leave()}
          >
            <ChevronDown aria-hidden="true" />
            Back to map
          </button>
        )}
        <EditableText
          className="pd-title"
          value={draft.title}
          placeholder="Name this workflow"
          label="Workflow name"
          autoEdit={creating}
          onChange={(title) => set({ title })}
        />
        <div className="pd-subtitle">
          <EditableText
            className="pd-summary"
            value={draft.summary}
            placeholder='One line: from what, to what. For example, "From an enquiry to a sent quote."'
            label="Summary"
            onChange={(summary) => set({ summary })}
          />
          {!creating && (
            <SaveStatus
              status={pending && status !== "error" ? "saving" : status}
            />
          )}
          {/* Status is hidden until it means something; a new process
              still says it isn't saved yet. */}
          {creating && (
            <span className="pd-status" data-status="new">
              New · not saved
            </span>
          )}
        </div>
      </header>

      {/* The same row as the map: View, then who's responsible. */}
      <div className="pd-view-row">
        {!creating && !embedded && (
          <ViewSwitch processId={process!.id} view="details" />
        )}
        <Field label="Area">
          <ChooseEntity
            kind="department"
            value={draft.group}
            placeholder="Choose area"
            onChange={(group) => set({ group })}
          />
        </Field>
        <Field label="Owner">
          <ChooseEntity
            kind="person"
            value={draft.owner}
            placeholder="Choose owner"
            onChange={(owner) => set({ owner })}
          />
        </Field>
        {!creating && (
          <AutomationScore steps={processSteps(process!.lifecycle)} />
        )}
        {questions.length > 0 && (
          <button
            type="button"
            className="process-question-pill"
            onClick={() =>
              document
                .getElementById("pd-open-questions")
                ?.scrollIntoView({ behavior: "smooth", block: "center" })
            }
          >
            {questions.length === 1
              ? "1 open question"
              : `${questions.length} open questions`}
          </button>
        )}
      </div>

      <div className="pd-overview pd-purpose">
        <Field label="What it's for">
          <EditableText
            multiline
            value={draft.purpose}
            placeholder="What should this achieve, and why does it matter?"
            label="What it's for"
            onChange={(purpose) => set({ purpose })}
          />
        </Field>
      </div>

      {/* Read from the map, not typed in here. */}
      {!creating && <ProcessIO process={process!} />}

      <div className="pd-lower">
        <section className="pd-guidance" aria-labelledby="pd-guidance-title">
          <div className="pd-section-heading">
            <h2 id="pd-guidance-title">Guidance</h2>
          </div>
          <div className="pd-guidance-columns">
            {(
              [
                [
                  "prerequisites",
                  "Before you begin",
                  "What to check or have ready first",
                  "Add a check",
                ],
                [
                  "exceptions",
                  "Exceptions",
                  "What can go wrong, and who to tell",
                  "Add an exception",
                ],
                [
                  "controls",
                  "Controls",
                  "What to keep as evidence, e.g. a photo of the finished work",
                  "Add a control",
                ],
              ] as const
            ).map(([key, title, hint, addLabel]) => (
              <EditableList
                key={key}
                title={title}
                hint={hint}
                addLabel={addLabel}
                items={draft[key]}
                onChange={(items) => set({ [key]: items })}
              />
            ))}
          </div>
        </section>
        <aside className="pd-aside">
          <OpenQuestions
            questions={questions}
            answered={draft.open_questions.filter((q) => q.answer.trim())}
            onAnswer={(qid, text) =>
              setDraft((d) => answer(d, qid, text, today()))
            }
            onDismiss={(qid) => setDraft((d) => dismiss(d, qid))}
            onAsk={(question, forPerson) =>
              set({
                open_questions: [
                  ...draft.open_questions,
                  {
                    id: slugId(
                      "question",
                      draft.open_questions.map((q) => q.id),
                    ),
                    question,
                    for: forPerson,
                    answer: "",
                    answered_at: null,
                  },
                ],
              })
            }
          />
          {creating && <DraftWithAi title={draft.title} />}
          <Facts process={process} title={draft.title} />
        </aside>
      </div>

      {creating && (
        <SaveBar
          message="This workflow isn't created yet"
          detail="Only the name is needed. Everything else can be filled in now or later."
          error={error}
          saveLabel="Create workflow"
          saving={creatingNow}
          disabled={!draft.title.trim()}
          onSave={() => void create()}
          onDiscard={() => void leave()}
          discardLabel="Cancel"
        />
      )}
      {!creating && status === "error" && (
        <SaveBar
          message="That change couldn't be saved"
          error={error}
          saveLabel="Try again"
          saving={false}
          onSave={() => void flush()}
          onDiscard={() => {
            setDraft(saved);
            setStatus("idle");
            setError("");
          }}
          discardLabel="Undo the change"
        />
      )}
    </section>
  );
}

function SaveStatus({
  status,
}: {
  status: "idle" | "saving" | "saved" | "error";
}) {
  if (status === "idle")
    return <span className="pd-save-status">Changes save as you go</span>;
  return (
    <span className="pd-save-status" data-status={status} role="status">
      {status === "saving"
        ? "Saving…"
        : status === "saved"
          ? "All changes saved"
          : "Not saved"}
    </span>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="pd-field">
      <div className="pd-field-label">{label}</div>
      {children}
    </div>
  );
}

/** Guidance: one short point per line, each editable on its own. */
function EditableList({
  title,
  hint,
  addLabel,
  items,
  onChange,
}: {
  title: string;
  hint: string;
  addLabel: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="pd-list">
      <div className="pd-list-heading">
        <h3>{title}</h3>
        <p>{hint}</p>
      </div>
      <ul>
        {items.map((item, i) => (
          <li key={`${i}-${item}`}>
            <EditableText
              value={item}
              placeholder={hint}
              label={`${title} line ${i + 1}`}
              onChange={(text) =>
                onChange(
                  text.trim()
                    ? items.map((x, j) => (j === i ? text.trim() : x))
                    : items.filter((_, j) => j !== i),
                )
              }
            />
            <button
              type="button"
              className="pd-list-remove"
              aria-label={`Remove "${item}"`}
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            >
              <X aria-hidden="true" />
            </button>
          </li>
        ))}
        {adding && (
          <li>
            <EditableText
              autoEdit
              value=""
              placeholder={hint}
              label={`New ${title.toLowerCase()} line`}
              onChange={(text) => {
                if (text.trim()) onChange([...items, text.trim()]);
                setAdding(false);
              }}
            />
          </li>
        )}
      </ul>
      <button
        type="button"
        className="pd-list-add"
        onClick={() => setAdding(true)}
      >
        <Plus aria-hidden="true" /> {addLabel}
      </button>
    </div>
  );
}

/** A department or person: an entity link with remove and change, or a
 * chooser when empty. */
export function ChooseEntity({
  kind,
  value,
  placeholder,
  onChange,
}: {
  kind: "department" | "person";
  value: string | null;
  placeholder: string;
  onChange: (value: string | null) => void;
}) {
  // An owner can be a person's record or, in older files, a role name.
  const known = !!value && pickerOptions(kind).some((o) => o.id === value);
  return (
    <EntityPicker
      kind={kind}
      value={value}
      onPick={onChange}
      newLabel={kind === "department" ? "New area" : "Add a person"}
      onNew={() =>
        kind === "department"
          ? (window.location.hash = "/business-map/departments")
          : openDefinitionEditor({ kind: "person" })
      }
      trigger={(open) =>
        value ? (
          <span className="pd-entity">
            <EntityLink
              kind={kind}
              id={known ? value : null}
              label={known ? undefined : value}
              onRemove={() => onChange(null)}
            />
            <button
              type="button"
              className="pd-entity-change"
              aria-label={
                kind === "department" ? "Change area" : "Change owner"
              }
              onClick={open}
            >
              <Plus aria-hidden="true" />
            </button>
          </span>
        ) : (
          <EntityChoose label={placeholder} onClick={open} />
        )
      }
    />
  );
}

function OpenQuestions({
  questions,
  answered,
  onAnswer,
  onDismiss,
  onAsk,
}: {
  questions: { id: string; question: string; for: string | null }[];
  answered: {
    id: string;
    question: string;
    answer: string;
    answered_at: string | null;
  }[];
  onAnswer: (id: string, text: string) => void;
  onDismiss: (id: string) => void;
  onAsk: (question: string, forPerson: string | null) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState(false);
  return (
    <section
      id="pd-open-questions"
      className="pd-questions"
      aria-label="Open questions"
    >
      {questions.map((q) => (
        <div key={q.id || "clarification"} className="pd-question">
          <div className="pd-question-heading">
            <strong>Open question</strong>
            {q.for && <span>for {entityName("person", q.for)}</span>}
          </div>
          <p>{referenceText(q.question)}</p>
          <textarea
            rows={2}
            placeholder="Write the answer…"
            aria-label={`Answer: ${referenceText(q.question)}`}
            value={answers[q.id] ?? ""}
            onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
          />
          <div className="pd-question-actions">
            <button
              type="button"
              className="pd-button pd-button-primary"
              disabled={!answers[q.id]?.trim()}
              onClick={() => onAnswer(q.id, answers[q.id])}
            >
              Answer and resolve
            </button>
            <button
              type="button"
              className="pd-button-text"
              onClick={() => onDismiss(q.id)}
            >
              Not a question
            </button>
          </div>
        </div>
      ))}
      {asking ? (
        <EditableText
          autoEdit
          value=""
          multiline
          placeholder="What needs deciding? Agents and people will see it here."
          label="New open question"
          onChange={(text) => {
            if (text.trim()) onAsk(text.trim(), null);
            setAsking(false);
          }}
        />
      ) : (
        <button
          type="button"
          className="pd-list-add"
          onClick={() => setAsking(true)}
        >
          <Plus aria-hidden="true" /> Ask a question
        </button>
      )}
      {answered.length > 0 && (
        <details className="pd-answered">
          <summary>Answered ({answered.length})</summary>
          {answered.map((q) => (
            <div key={q.id}>
              <p>{referenceText(q.question)}</p>
              <p className="pd-answer">{q.answer}</p>
              {q.answered_at && <small>{q.answered_at}</small>}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

function DraftWithAi({ title }: { title: string }) {
  const prompt = `Make a new Workmap called "${title.trim() || "New process"}" in this Workmap folder. Follow ~/.workmap/app/skills/workmapper/new-workmap/1-find-the-workspace.md.`;
  const [copied, setCopied] = useState(false);
  return (
    <section className="pd-ai">
      <h3>Rather have AI draft it?</h3>
      <p>
        Copy this into Claude Code or Codex. It asks you a few questions,
        draws the map and fills in this page, then you review it here.
      </p>
      <code>{prompt}</code>
      <button
        type="button"
        className="pd-button"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(prompt)
            .then(() => setCopied(true));
        }}
      >
        {copied ? "Copied" : "Copy prompt"}
      </button>
    </section>
  );
}

function Facts({ process, title }: { process?: Process; title: string }) {
  const tracks =
    process?.object &&
    `${entityName("object", process.object)}${process.state_property ? ` · ${process.state_property}` : ""}`;
  const parent = process
    ? brain.processes.find((p) =>
        (p.lifecycle?.containers ?? []).some((c) =>
          (c.references ?? []).some((r) => r.process === process.id),
        ),
      )
    : undefined;
  const file =
    process?.source ??
    `processes/${slugId(title || "new-workflow", [])}/process.md`;
  return (
    <dl className="pd-facts">
      <div>
        <dt>Tracks</dt>
        <dd>
          {tracks || (process ? "Not linked yet" : "Choose after saving")}
        </dd>
      </div>
      <div>
        <dt>Part of</dt>
        <dd>
          {parent ? (
            <a href={`#/processes/${parent.id}`}>
              {parent.process_role === "company-root"
                ? "Main map"
                : referenceText(parent.title)}
            </a>
          ) : process ? (
            "Not on a map yet"
          ) : (
            "Main map, once added"
          )}
        </dd>
      </div>
      <div>
        <dt>{process ? "File" : "Will create"}</dt>
        <dd className="pd-file">{file}</dd>
      </div>
    </dl>
  );
}
