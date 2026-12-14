import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addReview,
  finishParts,
  isFinished,
  readiness,
  removeReview,
  reviewOf,
  setWho,
  whoOf,
} from "./step-model.mjs";

const step = (extra = {}) => ({
  id: "draft",
  title: "Draft the email",
  from: "new",
  to: "sent",
  action: null,
  step: null,
  trigger: "manual",
  notes: "",
  ...extra,
});

test("a step is done by a human, by AI, or not chosen yet", () => {
  assert.equal(whoOf(step()), null);
  assert.equal(whoOf(step({ by: "helen" })), "human");
  assert.equal(whoOf(step({ by: "helen", agent: "quote-agent" })), "ai");
  assert.equal(whoOf(step({ ai: "Claude Code" })), "ai");
  assert.equal(whoOf(step({ trigger: "automatic", automation: "automated" })), "ai");
});

test("choosing who clears the other kind", () => {
  const ai = setWho(step({ by: "helen" }), "ai", "quote-agent", "agent");
  assert.deepEqual([ai.by, ai.agent, ai.trigger, ai.automation], [null, "quote-agent", "automatic", "automated"]);
  const skill = setWho(ai, "ai", "write-follow-ups", "skill");
  assert.deepEqual([skill.agent, skill.ai], [null, "write-follow-ups"]);
  const human = setWho(skill, "human", "sales");
  assert.deepEqual([human.by, human.agent, human.ai, human.trigger], ["sales", null, undefined, "manual"]);
});

test("an action is finished once it says who does it and how", () => {
  assert.deepEqual(finishParts(step()).map((p) => p.done), [false, false]);
  assert.equal(isFinished(step({ by: "helen", instructions: ["Check the price"] })), true);
  assert.equal(isFinished(step({ by: "helen", file: "steps/draft.md" })), true);
});

test("a review sits on the arrow after its action, and comes off again", () => {
  const steps = addReview([step()], "draft", "review-1", "helen");
  const review = reviewOf(steps, "draft");
  assert.equal(steps.find((t) => t.id === "draft").to, null);
  assert.deepEqual([review.after, review.to, review.by, review.from], ["draft", "sent", "helen", null]);
  assert.equal(addReview(steps, "draft", "review-2", "").length, 2, "one review per action");
  const back = removeReview(steps, "review-1");
  assert.deepEqual(back, [step()]);
});

test("a review lists what's left: who, where, what to check, how to answer", () => {
  const [, review] = addReview([step()], "draft", "r", "");
  assert.deepEqual(finishParts(review).map((p) => p.key), ["who", "where", "checks", "answers"]);
  assert.equal(isFinished(review), false);
  const done = {
    ...review,
    by: "helen",
    review: { via: "slack", where: "#approvals", checks: ["Price"], approved: "✅", changes: "Reply" },
  };
  assert.equal(isFinished(done), true);
  assert.equal(finishParts({ ...done, review: { ...done.review, via: "in-person", where: "" } })[1].done, true);
});

test("readiness counts finished steps, leaving out outside changes", () => {
  const steps = [
    step({ by: "a", file: "x.md" }),
    step({ id: "b" }),
    step({ id: "c", trigger: "external" }),
  ];
  assert.deepEqual(readiness(steps), { total: 2, ready: 1, toFinish: 1 });
});
