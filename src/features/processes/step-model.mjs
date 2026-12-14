// Who does each step, its review, and what's left to finish it.
//
// An action is done by a human (a person or an area: `by`) or by AI (an
// agent: `agent`, or a skill or AI app: `ai`). A review is a step of its
// own that follows the action it checks (`after`), with a `review` block
// saying where it's asked, what to check and how the reviewer answers.

import { levelOf } from "./automation.mjs";

/** AI apps a step can run in directly, with no agent or skill. */
export const AI_APPS = ["Claude Code", "Codex", "Claude"];

/** Where a review is asked. */
export const REVIEW_CHANNELS = [
  ["slack", "Slack"],
  ["email", "Email"],
  ["tool", "In the tool"],
  ["in-person", "In person"],
];

export const isReview = (step) => !!step.review;

/** "human", "ai", or null while nobody has been chosen. */
export function whoOf(step) {
  if (step.agent || step.ai) return "ai";
  if (step.by) return "human";
  if (!step.review && levelOf(step) === "automated") return "ai";
  return null;
}

/** The review step that checks this action, if there is one. */
export const reviewOf = (steps, actionId) =>
  steps.find((t) => t.review && t.after === actionId);

const hasInstructions = (step) =>
  !!(
    step.description?.trim() ||
    (step.description === undefined &&
      (step.file || step.step || step.instructions?.some((l) => l.trim())))
  );

/**
 * What a step needs before it's finished, in order. The first part not done
 * is the next thing to do.
 */
export function finishParts(step) {
  if (step.review) {
    const r = step.review;
    return [
      { key: "who", label: "Who reviews", done: whoOf(step) !== null },
      {
        key: "where",
        label: "Where it's asked",
        done: !!r.via && (r.via === "in-person" || !!r.where?.trim()),
      },
      {
        key: "checks",
        label: "What to check",
        done: !!r.checks?.some((l) => l.trim()),
      },
      {
        key: "answers",
        label: "How they answer",
        done: !!(r.approved?.trim() && r.changes?.trim()),
      },
    ];
  }
  return [
    { key: "who", label: "Who does it", done: whoOf(step) !== null },
    { key: "how", label: "How it's done", done: hasInstructions(step) },
  ];
}

export const isFinished = (step) => finishParts(step).every((p) => p.done);

/** Steps that count towards "ready": everything except outside changes. */
export function readiness(steps) {
  const counted = steps.filter((t) => t.trigger !== "external");
  const ready = counted.filter(isFinished).length;
  return { total: counted.length, ready, toFinish: counted.length - ready };
}

/**
 * Put a review on the arrow after an action: the action now leads to the
 * review, and the review leads where the action went. `reviewer` is a
 * person's or area's ID, or "" for not chosen yet.
 */
export function addReview(steps, actionId, id, reviewer) {
  const action = steps.find((t) => t.id === actionId);
  if (!action || reviewOf(steps, actionId)) return steps;
  const review = {
    id,
    title: `Review: ${action.title}`,
    from: null,
    to: action.to,
    after: action.id,
    action: null,
    step: null,
    trigger: "manual",
    notes: "",
    review: {},
    ...(reviewer ? { by: reviewer } : {}),
    ...(action.position
      ? { position: { x: action.position.x + 320, y: action.position.y } }
      : {}),
  };
  return [
    ...steps.map((t) => (t.id === actionId ? { ...t, to: null } : t)),
    review,
  ];
}

/** Take a review off the path: its action leads where the review did. */
export function removeReview(steps, reviewId) {
  const review = steps.find((t) => t.id === reviewId);
  if (!review?.review) return steps;
  return steps
    .filter((t) => t.id !== reviewId)
    .map((t) =>
      t.id === review.after && t.to === null ? { ...t, to: review.to } : t,
    );
}

/**
 * Set who does a step: a human (a person's or area's ID) or AI (an agent's
 * ID when `kind` is "agent"; otherwise a skill's ID or an AI app's name).
 */
export function setWho(step, who, id = null, kind = "agent") {
  const next = { ...step, by: null, agent: null };
  delete next.ai;
  delete next.automation_potential;
  if (who === "human") {
    next.trigger = "manual";
    next.automation = "manual";
    next.by = id;
  } else {
    next.trigger = step.review ? "manual" : "automatic";
    next.automation = step.review ? "manual" : "automated";
    if (id && kind === "agent") next.agent = id;
    else if (id) next.ai = id;
  }
  if (step.review) delete next.automation;
  return next;
}
