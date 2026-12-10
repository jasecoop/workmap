import test from "node:test";
import assert from "node:assert/strict";
import {
  addDepartment,
  addStep,
  askAbout,
  answerFollowUp,
  awaitingInsight,
  confidence,
  departmentChoices,
  describeStep,
  flowBrief,
  flowCopy,
  mappedPercent,
  maxFlowSteps,
  moveStep,
  nextStepToDescribe,
  parkStep,
  placeOwner,
  removeDepartment,
  recordReplies,
  sendMessage,
  squareState,
  startingDepartments,
  startingFlow,
  flowSuggestions,
  stepQuestion,
  storySentence,
  toggleOwner,
} from "./flow-model.ts";

const bakery = () =>
  startingFlow([
    { title: "Buy ingredients", note: "Flour, butter" },
    { title: "Bake bread" },
    { title: "Sell bread" },
    { title: "Get paid" },
  ]);

test("the flow starts with Claude Code's steps", () => {
  const flow = bakery();
  assert.deepEqual(
    flow.map((s) => [s.id, s.title]),
    [
      ["s1", "Buy ingredients"],
      ["s2", "Bake bread"],
      ["s3", "Sell bread"],
      ["s4", "Get paid"],
    ],
  );
  assert.equal(flow[0].note, "Flour, butter");
});

test("it starts with the first six; the rest are offered", () => {
  const suggested = [
    "Design book",
    "Market book",
    "Sell book online",
    "Print book",
    "Distribute book",
    "Re-engage customers",
    "Run book launches",
  ].map((title) => ({ title }));
  const flow = startingFlow(suggested);
  assert.equal(flow.length, 6);
  assert.equal(flow.at(-1).title, "Re-engage customers");
  assert.deepEqual(
    flowSuggestions(flow, suggested).map((s) => s.title),
    ["Run book launches"],
  );
});

test("steps are added once, up to the limit, and can be moved", () => {
  let flow = bakery();
  assert.equal(addStep(flow, " get PAID ").length, 4);
  flow = addStep(flow, "Deliver to cafés");
  assert.equal(flow.at(-1).id, "s5");
  while (flow.length < maxFlowSteps) flow = addStep(flow, `Step ${flow.length}`);
  assert.equal(addStep(flow, "One too many").length, maxFlowSteps);
  const moved = moveStep(bakery(), "s2", -1);
  assert.deepEqual(moved.map((s) => s.id), ["s2", "s1", "s3", "s4"]);
  assert.equal(moveStep(moved, "s2", -1), moved);
});

test("the flow reads back as one sentence", () => {
  assert.equal(
    storySentence("business", "Crumb & Co", bakery()),
    "At Crumb & Co we buy ingredients, bake bread, sell bread and get paid.",
  );
  assert.equal(
    storySentence("work", "Sam", startingFlow([{ title: "Plan the week" }])),
    "I plan the week.",
  );
  assert.match(flowCopy("department", "Sales").title, /What does Sales do/);
  assert.equal(storySentence("business", "X", []), "");
});

test("departments start from suggestions; Me and common ones are offered", () => {
  assert.deepEqual(startingDepartments("business", ["Kitchen", "kitchen", "Shop"]), [
    "Kitchen",
    "Shop",
  ]);
  assert.deepEqual(startingDepartments("work", ["Design"]), ["Me", "Design"]);
  assert.deepEqual(addDepartment(["Shop"], " shop "), ["Shop"]);
  assert.deepEqual(departmentChoices("business", ["Bakery"], ["Kitchen", "Shop"]), [
    "Bakery",
    "Kitchen",
    "Shop",
    "Me",
  ]);
  assert.deepEqual(departmentChoices("project", [], []), ["Design", "Build", "Client", "Me"]);
});

test("owners go on and off steps, and leave with their department", () => {
  let flow = placeOwner(bakery(), "s3", "Shop");
  flow = placeOwner(flow, "s3", "Shop");
  flow = placeOwner(flow, "s3", "Wholesale");
  assert.deepEqual(flow[2].owners, ["Shop", "Wholesale"]);
  assert.deepEqual(toggleOwner(flow, "s3", "Shop")[2].owners, ["Wholesale"]);
  const removed = removeDepartment(["Shop", "Wholesale"], flow, "Shop");
  assert.deepEqual(removed.departments, ["Wholesale"]);
  assert.deepEqual(removed.flow[2].owners, ["Wholesale"]);
});

test("describing a step moves its revision on only when the words change", () => {
  let flow = describeStep(bakery(), "s4", "Square at the till; Xero invoices weekly.");
  assert.equal(flow[3].revision, 1);
  flow = describeStep(flow, "s4", " Square at the till; Xero invoices weekly. ");
  assert.equal(flow[3].revision, 1);
  flow = answerFollowUp(flow, "s4", "How late is late?", "14 days");
  flow = answerFollowUp(flow, "s4", "How late is late?", "30 days");
  assert.deepEqual(flow[3].followUps, [{ question: "How late is late?", answer: "30 days" }]);
  assert.equal(flow[3].revision, 3);
});

test("confidence comes from Claude Code's insight, or a guess until it replies", () => {
  let flow = bakery();
  assert.equal(confidence(flow[0], {}), 0);
  flow = placeOwner(flow, "s1", "Office");
  assert.equal(confidence(flow[0], {}), 1);
  flow = describeStep(flow, "s1", "We order flour from the mill every Monday by email.");
  assert.equal(confidence(flow[0], {}), 2);
  assert.ok(awaitingInsight(flow[0], {}));
  const insights = { s1: { revision: 1, confidence: 4, inside: [] } };
  assert.equal(confidence(flow[0], insights), 4);
  assert.ok(!awaitingInsight(flow[0], insights));
  // A newer description keeps the last judgement until it's read.
  flow = describeStep(flow, "s1", "Different words.");
  assert.equal(confidence(flow[0], insights), 4);
  assert.ok(awaitingInsight(flow[0], insights));
  assert.equal(mappedPercent(flow, insights), 25);
  assert.equal(mappedPercent([], {}), 0);
});

test("questions are plain, and the least-known step is asked first", () => {
  const flow = bakery();
  assert.equal(
    stepQuestion(flow, "s4"),
    "Once you’ve sold bread, what happens until you get paid?",
  );
  assert.equal(
    stepQuestion(flow, "s1"),
    "How do you buy ingredients? Walk us through it from the start.",
  );
  assert.equal(stepQuestion(flow, "s2"), "What happens when you bake bread? Walk us through it.");
  const insights = { s1: { revision: 0, confidence: 2, inside: [] } };
  assert.equal(nextStepToDescribe(flow, insights).id, "s2");
  // Claude Code's own question wins over the plain one.
  const asked = { s2: { revision: 0, confidence: 0, inside: [], question: "Who starts the dough at 4am?" } };
  assert.equal(askAbout(flow, "s2", asked), "Who starts the dough at 4am?");
  assert.equal(askAbout(flow, "s3", asked), stepQuestion(flow, "s3"));
  // After a step: the next one along that isn't clear yet.
  const clear = { s2: { revision: 0, confidence: 4, inside: [] } };
  assert.equal(nextStepToDescribe(flow, clear, "s1").id, "s3");
});

test("a step parked for later comes back last; a skipped one never", () => {
  let flow = parkStep(bakery(), "s1", "later");
  flow = parkStep(flow, "s2", "skipped");
  assert.equal(nextStepToDescribe(flow, {}).id, "s3");
  assert.equal(nextStepToDescribe(flow, {}, "s3").id, "s4");
  // Once the rest are clear, the later one is offered; the skipped one isn't.
  const clear = {
    s3: { revision: 0, confidence: 4, inside: [] },
    s4: { revision: 0, confidence: 4, inside: [] },
  };
  assert.equal(nextStepToDescribe(flow, clear, "s4").id, "s1");
  assert.equal(nextStepToDescribe(parkStep(flow, "s1", "skipped"), clear), undefined);
  // Talking about a step brings it back; a skip stays.
  const back = sendMessage(sendMessage(flow, "s1", "Steven orders on Fridays"), "s2", "Dan bakes");
  assert.equal(back[0].parked, undefined);
  assert.equal(back[1].parked, "skipped");
});

test("each step's square: clear, started, not started, later or skipped", () => {
  let flow = parkStep(bakery(), "s3", "later");
  flow = parkStep(flow, "s4", "skipped");
  const insights = {
    s1: { revision: 0, confidence: 4, inside: [] },
    s2: { revision: 0, confidence: 2, inside: [] },
  };
  assert.deepEqual(
    flow.map((s) => squareState(s, insights)),
    ["clear", "started", "later", "skipped"],
  );
  assert.equal(squareState(bakery()[0], {}), "todo");
});

test("the brief lists the steps, owners and what's inside each", () => {
  let flow = placeOwner(bakery(), "s4", "Office");
  flow = describeStep(flow, "s4", "Xero invoices weekly.");
  const text = flowBrief(
    "business",
    flow,
    ["Kitchen", "Office", "Me"],
    [
      { title: "Run baking classes", ticked: true },
      { title: "Hire a baker", ticked: false },
    ],
    { s4: { revision: 1, confidence: 3, inside: [{ title: "Send invoices", who: "Office", tools: ["Xero"] }] } },
  );
  assert.match(text, /big steps: 1\. Buy ingredients; 2\. Bake bread; 3\. Sell bread; 4\. Get paid\./);
  assert.match(text, /Departments: Kitchen, Office, Me\./);
  assert.match(text, /Step 4, Get paid \(looked after by Office\)\. In their words: “Xero invoices weekly\.”/);
  assert.match(text, /Steps inside: Send invoices by Office in Xero/);
  assert.match(text, /Other regular processes: Run baking classes\./);
  assert.ok(!text.includes("Hire a baker"));
  assert.equal(flowBrief("business", [], [], [], {}), "");
});

test("a step's chat: messages move the revision on, and each reply joins once", () => {
  let flow = sendMessage(bakery(), "s4", "  Cafés get a weekly Xero invoice. ");
  flow = sendMessage(flow, "s4", "   ");
  const step = flow[3];
  assert.equal(step.revision, 1);
  assert.deepEqual(step.chat, [{ id: "u1", role: "user", text: "Cafés get a weekly Xero invoice." }]);
  assert.equal(step.answer, "Cafés get a weekly Xero invoice.");
  // Nothing new until Claude Code replies to this revision.
  assert.equal(recordReplies(flow, {}), flow);
  const insights = { s4: { revision: 1, confidence: 2, inside: [], reply: "How late before chasing?" } };
  flow = recordReplies(flow, insights);
  assert.deepEqual(flow[3].chat.at(-1), { id: "a1", role: "assistant", text: "How late before chasing?" });
  assert.equal(recordReplies(flow, insights), flow);
  flow = sendMessage(flow, "s4", "14 days");
  assert.equal(flow[3].answer, "Cafés get a weekly Xero invoice.\n14 days");
  assert.equal(flow[3].chat.at(-1).id, "u2");
});
