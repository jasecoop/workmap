// What a step still needs before it's ready (Paper board ⑪): the parts from
// finishParts, each saying what was chosen or what's missing. The card
// shows them as a short list; the step window shows them as a checklist
// whose buttons jump to the field.
import { Check } from "lucide-react";
import { finishParts, REVIEW_CHANNELS, whoOf } from "./step-model.mjs";
import { doerName } from "./StepCard";
import type { LifecycleTransition } from "./lifecycle-types";

export type ChecklistItem = {
  key: string;
  label: string;
  done: boolean;
  /** What was chosen, when it's done: "Helen Marsh · Human". */
  detail?: string;
  /** What's missing, when it isn't. */
  missing: string;
  /** The button: what it does next. */
  action: string;
};

const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;
const lines = (list?: string[]) => (list ?? []).filter((l) => l.trim());

export function checklistOf(step: LifecycleTransition): ChecklistItem[] {
  const r = step.review ?? {};
  const who = whoOf(step);
  const doer = doerName(step);
  const items: Record<string, Omit<ChecklistItem, "key" | "label" | "done">> = {
    who: {
      detail: doer && `${doer} · ${who === "ai" ? "AI" : "Human"}`,
      missing: step.review
        ? "Choose the person or area who reviews it."
        : "Choose a person, an area or an AI.",
      action: "Choose",
    },
    how: {
      detail: step.file
        ? step.file.split("/").pop()
        : step.step
          ? "Instructions file"
          : count(lines(step.instructions).length, "instruction"),
      missing: "Nothing yet. Write the steps, or link a file to follow.",
      action: "Add instructions",
    },
    where: {
      detail: [REVIEW_CHANNELS.find(([v]) => v === r.via)?.[1], r.where?.trim()]
        .filter(Boolean)
        .join(" · "),
      missing: "Slack, email, in the tool or in person.",
      action: "Choose",
    },
    checks: {
      detail: count(lines(r.checks).length, "check"),
      missing: "One line for each thing they look at.",
      action: "Add checks",
    },
    answers: {
      detail: "Approved and Changes needed",
      missing: "What Approved and Changes needed look like there.",
      action: "Add answers",
    },
  };
  return finishParts(step).map((part) => ({
    ...part,
    ...items[part.key],
  }));
}

/** At the top of the step window: "Ready to hand over · 1 of 2". */
export function StepChecklist({
  step,
  onJump,
}: {
  step: LifecycleTransition;
  onJump: (key: string) => void;
}) {
  const items = checklistOf(step);
  const done = items.filter((i) => i.done).length;
  const next = items.find((i) => !i.done);
  return (
    <section className="step-checklist" aria-labelledby="step-checklist-title">
      <div className="step-checklist-head">
        <h3 id="step-checklist-title">
          {next ? "Ready to hand over" : "Ready"}
        </h3>
        <span>
          {done} of {items.length}
        </span>
      </div>
      <ul>
        {items.map((item) => (
          <li
            key={item.key}
            data-done={item.done || undefined}
            data-next={item === next || undefined}
          >
            <span className="step-checklist-mark" aria-hidden="true">
              {item.done && <Check />}
            </span>
            <span className="step-checklist-text">
              <strong>{item.label}</strong>
              <small>{item.done ? item.detail : item.missing}</small>
            </span>
            <button
              type="button"
              className={item === next ? "is-primary" : undefined}
              onClick={() => onJump(item.key)}
            >
              {item.done ? "Change" : item.action}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
