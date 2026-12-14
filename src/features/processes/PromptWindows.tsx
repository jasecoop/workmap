// The Action and Decision windows' main parts (Paper: "Workmap · decision
// window", board ④): who does or decides it as two large cards, Person or
// AI, and the text that matters most in a large area: what happens in a
// step, or the rules AI follows for a decision. That text is saved as the
// step's or decision's own Markdown file (see prompt-files.mjs).

import { Bot, FileText, PenLine, Sparkles, Workflow } from "lucide-react";
import { ChoiceSelect, InitialsAvatar } from "@/components/choice-select";
import brain from "../../lib/brain";
import type {
  LifecycleTransition,
  ProcessDecision,
} from "./lifecycle-types";
import {
  descriptionFromPrompt,
  ownsFile,
  rulesFromPrompt,
} from "./prompt-files.mjs";
import { PersonOrAreaSelect } from "./ElementForms";
import { ElementWindow, Segmented } from "./ElementWindow";
import { WhoCards } from "./WhoCards";
import "./prompt-windows.css";

const stepFileOf = (processId: string, key: string) =>
  brain.stepFiles?.[processId]?.[key];

/** Where a new prompt file will be saved, for the line under the text. */
const savedAs = (processId: string, folder: string, file?: string | null) =>
  ownsFile(file, folder as "decisions", processId)
    ? file!
    : processId === "new-process"
      ? `${folder}/… (with the process)`
      : `${folder}/${processId}/…`;

/**
 * "What happens here?": the step described in plain words. Saved as the
 * step's own file. A step that follows another file (a skill's stage, say)
 * shows that file instead, with a way to write its own.
 */
export function DescribeField({
  processId,
  containerId,
  value,
  onChange,
}: {
  processId: string;
  containerId: string;
  value: LifecycleTransition;
  onChange: (value: LifecycleTransition) => void;
}) {
  const file = stepFileOf(processId, `${containerId}/${value.id}`);
  const owned = ownsFile(value.file, "instructions", processId);
  if (value.description === undefined && value.file && !owned)
    return (
      <section className="describe-field" data-finish="how">
        <h3>What happens here?</h3>
        <div className="describe-follows">
          <FileText aria-hidden="true" />
          <div>
            <span>
              Follows <code>{value.file}</code>
            </span>
            {value.summary?.text && <p>{value.summary.text}</p>}
          </div>
          <button
            type="button"
            onClick={() => {
              const next: LifecycleTransition = { ...value, description: "" };
              delete next.file;
              delete next.summary;
              onChange(next);
            }}
          >
            Write it here instead
          </button>
        </div>
      </section>
    );
  const text =
    value.description ??
    (owned
      ? descriptionFromPrompt(file?.text)
      : (value.instructions ?? []).join("\n"));
  return (
    <section className="describe-field" data-finish="how">
      <h3>What happens here?</h3>
      <textarea
        aria-label="What happens here?"
        rows={5}
        placeholder="Describe it like you'd explain it to someone new. Who opens what, what they check, what they send."
        value={text}
        onChange={(e) => onChange({ ...value, description: e.target.value })}
      />
      <p className="describe-saved">
        <FileText aria-hidden="true" />
        Saved as <code>{savedAs(processId, "instructions", value.file)}</code>
        {value.summary?.text && !value.description && (
          <span> · {value.summary.text}</span>
        )}
      </p>
    </section>
  );
}

const SURE = [60, 70, 80, 90, 95];

/** Who decides a decision, and for AI, where its instructions come from. */
export function DecisionWhoFields({
  processId,
  containerId,
  value,
  onChange,
}: {
  processId: string;
  containerId: string;
  value: ProcessDecision;
  onChange: (value: ProcessDecision) => void;
}) {
  const ai = value.decided_by !== "person";
  const file = stepFileOf(processId, `${containerId}/decision:${value.id}`);
  const owned = ownsFile(value.file, "decisions", processId);
  // Rules this map wrote reopen as written; any other file as a file.
  const source =
    value.source ??
    (owned
      ? "written"
      : value.file
        ? "file"
        : value.who || value.skill
          ? "agent"
          : "written");
  const rules =
    value.rules ?? (owned ? rulesFromPrompt(file?.text) : []);
  const set = (patch: Partial<ProcessDecision>) => {
    const next: ProcessDecision = { ...value, ...patch };
    for (const key of Object.keys(patch) as (keyof ProcessDecision)[])
      if (patch[key] === undefined) delete next[key];
    onChange(next);
  };
  const missing = (value.answers ?? []).filter(
    (a) => a.trim() && file?.text && !file.text.includes(a.trim()),
  );
  return (
    <section className="decision-who">
      <WhoCards
        question="Who decides?"
        value={ai ? "ai" : "human"}
        person="Someone picks each time"
        ai="Works it out from instructions"
        onChange={(kind) =>
          set(
            kind === "human"
              ? {
                  decided_by: "person",
                  who: null,
                  skill: undefined,
                  source: undefined,
                  note: undefined,
                  ask: undefined,
                  rules: undefined,
                  ...(owned ? { file: undefined, summary: undefined } : {}),
                }
              : { decided_by: "agent", who: null, source: "written" },
          )
        }
      />
      {ai ? (
        <div className="decision-ai">
          <div className="decision-ai-head">
            <span>Instructions</span>
            <Segmented
              label="Instructions"
              value={source}
              options={[
                ["written", "Write them"],
                ["file", "Use a file"],
                ["agent", "Agent or skill"],
              ]}
              onChange={(next) =>
                set({
                  source: next,
                  ...(next === "agent" || (next === "file" && owned)
                    ? { file: undefined, summary: undefined, rules: undefined }
                    : {}),
                  ...(next === "written" && value.file && !owned
                    ? { file: undefined, summary: undefined }
                    : {}),
                  ...(next !== "agent"
                    ? { who: null, skill: undefined, note: undefined }
                    : {}),
                })
              }
            />
          </div>
          {source === "written" && (
            <>
              <textarea
                aria-label="Rules"
                rows={4}
                placeholder={
                  "One rule per line, like you'd tell someone new.\nSay Yes if the job is within 30 miles."
                }
                value={rules.join("\n")}
                onChange={(e) => set({ rules: e.target.value.split("\n") })}
              />
              <p className="describe-saved">
                <FileText aria-hidden="true" />
                Saved as <code>{savedAs(processId, "decisions", value.file)}</code>
                , with the question and its answers
              </p>
            </>
          )}
          {source === "file" && (
            <>
              <input
                aria-label="File it follows"
                placeholder="handbook/quoting.md#Which jobs"
                value={owned ? "" : (value.file ?? "")}
                onChange={(e) =>
                  set({
                    file: e.target.value.trim() || undefined,
                    summary: undefined,
                  })
                }
              />
              {file && !owned ? (
                <p className="decision-file-read">
                  {value.summary?.text ?? `${file.lines} lines`}
                  {missing.length > 0 && (
                    <span className="decision-file-warn">
                      Doesn't name {missing.join(", ")}, so the answers are
                      added when it's asked.
                    </span>
                  )}
                </p>
              ) : (
                <p className="describe-saved">
                  A file in the folder, or one section of it with #Heading.
                  It's pointed at, never copied.
                </p>
              )}
            </>
          )}
          {source === "agent" && (
            <>
              <ChoiceSelect
                label="Agent or skill"
                value={
                  value.skill
                    ? `skill:${value.skill}`
                    : value.who
                      ? `agent:${value.who}`
                      : ""
                }
                placeholder="Choose an agent or a skill…"
                onChange={(choice) => {
                  const [kind, ...rest] = choice.split(":");
                  const id = rest.join(":") || null;
                  set(
                    kind === "skill"
                      ? { skill: id, who: null }
                      : { who: id, skill: undefined },
                  );
                }}
                options={[
                  { value: "", label: "Choose an agent or a skill…" },
                  ...brain.agents.map((a) => ({
                    value: `agent:${a.id}`,
                    label: a.title,
                    detail: "Agent",
                    icon: <Bot aria-hidden="true" />,
                  })),
                  ...brain.tools
                    .filter((t) => t.resourceType === "skill")
                    .map((s) => ({
                      value: `skill:${s.id}`,
                      label: s.title,
                      detail: "Skill",
                    })),
                ]}
              />
              <input
                aria-label="Anything to add for this question"
                placeholder="Anything to add for this question? Optional"
                value={value.note ?? ""}
                onChange={(e) => set({ note: e.target.value || undefined })}
              />
              <p className="describe-saved">
                Its own file says how it works; this question adds only the
                answers to pick from.
              </p>
            </>
          )}
          <div className="decision-unsure">
            <input
              type="checkbox"
              role="switch"
              aria-label="Ask a person when it's not sure"
              checked={!!value.ask}
              onChange={(e) =>
                set({
                  ask: e.target.checked ? { below: 80, who: null } : undefined,
                })
              }
            />
            {value.ask ? (
              <>
                <span>If it's less than</span>
                <select
                  aria-label="How sure"
                  value={value.ask.below}
                  onChange={(e) =>
                    set({
                      ask: { ...value.ask!, below: Number(e.target.value) },
                    })
                  }
                >
                  {SURE.map((n) => (
                    <option key={n} value={n}>
                      {n}%
                    </option>
                  ))}
                </select>
                <span>sure, ask</span>
                <div className="decision-unsure-who">
                  <PersonOrAreaSelect
                    label="Who to ask"
                    value={value.ask.who}
                    onChange={(who) => set({ ask: { ...value.ask!, who } })}
                  />
                </div>
              </>
            ) : (
              <span className="decision-unsure-off">
                Ask a person when it's not sure
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="decision-person">
          <span>Who picks</span>
          <ChoiceSelect
            label="Who picks"
            value={value.who ?? ""}
            placeholder="Choose a person…"
            onChange={(who) => set({ who: who || null })}
            options={[
              { value: "", label: "Choose a person…" },
              ...brain.people.map((p) => ({
                value: p.id,
                label: p.title,
                detail: p.role,
                icon: <InitialsAvatar name={p.title} />,
              })),
            ]}
          />
        </div>
      )}
    </section>
  );
}

/**
 * Adding a process: start from scratch (an empty process to draw), or map it
 * with the Workmapper, the guided questions that draw the map as you answer.
 * The Workmapper saves the new process and puts it on this map, so a map
 * with unsaved changes is saved first.
 */
export function ProcessStartWindow({
  canGuide,
  onScratch,
  onGuide,
  onClose,
}: {
  canGuide: boolean;
  onScratch: () => void;
  onGuide: () => void;
  onClose: () => void;
}) {
  return (
    <ElementWindow
      tone="subprocess"
      icon={Workflow}
      title="Add a process"
      help="A process with its own map, inside this one. How do you want to start?"
      onClose={onClose}
    >
      <div className="process-start">
        <button
          type="button"
          className="process-start-option"
          data-kind="guide"
          disabled={!canGuide}
          onClick={onGuide}
        >
          <span className="process-start-icon" aria-hidden="true">
            <Sparkles />
          </span>
          <span className="process-start-text">
            <strong>
              Map it with the Workmapper <em>Guided</em>
            </strong>
            <small>
              Answer a few quick questions: what starts it, the big steps, who
              does each. The map draws itself as you go.
            </small>
            {!canGuide && (
              <small className="process-start-note">
                Save this map first, then come back to map it.
              </small>
            )}
          </span>
        </button>
        <button
          type="button"
          className="process-start-option"
          onClick={onScratch}
        >
          <span className="process-start-icon" aria-hidden="true">
            <PenLine />
          </span>
          <span className="process-start-text">
            <strong>Start from scratch</strong>
            <small>An empty process. Name it now, then open it and draw.</small>
          </span>
        </button>
      </div>
    </ElementWindow>
  );
}
