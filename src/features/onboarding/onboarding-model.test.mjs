import assert from "node:assert/strict";
import test from "node:test";
import {
  actionQuestionsFor,
  addRecord,
  addTask,
  addUnique,
  answerLink,
  answerOwner,
  builtSummary,
  choiceForKey,
  connectPosition,
  defaultTasks,
  draftFindings,
  emptyAnswers,
  firstScreenOf,
  footerFor,
  fromClaudeCode,
  genericLinkQuestion,
  handedOver,
  linkQuestionsFor,
  mapperBrief,
  maxQuestions,
  onboardingSteps,
  prefill,
  recordChoices,
  sidebarIndex,
  sidebarState,
  sidebarSteps,
  singular,
  suggestedRecords,
  syncRecords,
  taskQuestion,
  taskRecordNames,
  taskSummary,
  toggleRecord,
  toggleTask,
  validEmail,
} from "./onboarding-model.ts";

const answers = (patch = {}) => ({ ...emptyAnswers(), ...patch });
const names = (records) => records.map((r) => r.name);
const task = (title, patch = {}) => ({
  title,
  tools: [],
  source: "Your role",
  ticked: true,
  ...patch,
});

// The profile Claude Code writes for a kitchen business.
const larkspur = () => ({
  usingFor: "business",
  name: "Larkspur Ceramics",
  roles: ["Founder or owner", "Kitchen designer"],
  website: "larkspurceramics.example",
  learnt: {
    summary: "Designs, builds and fits kitchens in Bristol.",
    notes: [{ title: "Pricing", path: "memory/knowledge/pricing.md" }],
  },
  tools: [
    { title: "HubSpot", app: "hubspot", connected: true },
    { title: "Xero", app: "xero", connected: true },
    { title: "Gmail", app: "gmail", connected: true },
    { title: "WhatsApp", connected: false },
  ],
  tasks: [
    { title: "Visit, measure and quote new enquiries", tools: ["HubSpot"], source: "HubSpot" },
    { title: "Chase quotes that haven't been answered", tools: ["HubSpot", "Gmail"], source: "HubSpot · Gmail" },
    { title: "Finalise kitchen designs", source: "Your role" },
    { title: "Send invoices and chase payments", tools: ["Xero"] },
  ],
  status: "in-workmap",
});

test("the profile fills the answers once, with its tasks ticked", () => {
  const a = prefill(answers(), larkspur(), "Fallback");
  assert.equal(a.name, "Larkspur Ceramics");
  assert.deepEqual(a.roles, ["Founder or owner", "Kitchen designer"]);
  assert.equal(a.description, "Designs, builds and fits kitchens in Bristol.");
  assert.equal(a.website, "larkspurceramics.example");
  assert.deepEqual(
    a.tools.map((t) => [t.title, t.provider, t.connected]),
    [
      ["HubSpot", "hubspot", true],
      ["Xero", "xero", true],
      ["Gmail", "gmail", true],
      ["WhatsApp", undefined, false],
    ],
  );
  assert.equal(a.tasks.length, 4);
  assert.ok(a.tasks.every((t) => t.ticked));
  // A task without a source is labelled with its tools.
  assert.equal(a.tasks[3].source, "Xero");
  // Later visits keep the person's changes.
  const changed = { ...a, ...toggleTask(a, a.tasks[0].title) };
  assert.equal(prefill(changed, larkspur()), changed);
});

test("without a profile the flow starts blank, with tasks from the role", () => {
  const a = prefill(answers(), null, "My workspace");
  assert.equal(a.name, "My workspace");
  assert.deepEqual(a.tools, []);
  assert.deepEqual(
    a.tasks.map((t) => [t.title, t.source]),
    [
      ["Answer customer enquiries", "Your role"],
      ["Send invoices and chase payments", "Your role"],
    ],
  );
  assert.deepEqual(
    defaultTasks(["Founder or owner", "Finance"]).map((t) => t.title),
    [
      "Win new customers",
      "Send quotes and proposals",
      "Send invoices and chase payments",
      "Pay suppliers",
    ],
  );
});

test("only a profile with the business in it counts as from Claude Code", () => {
  assert.equal(fromClaudeCode(null), false);
  assert.equal(fromClaudeCode({}), false);
  // What this page saves by itself (email and status) doesn't count.
  assert.equal(
    fromClaudeCode({ email: "a@b.example", status: "ready-to-build" }),
    false,
  );
  assert.equal(fromClaudeCode(larkspur()), true);
  assert.equal(handedOver({ status: "collecting" }), false);
  assert.equal(handedOver({ status: "in-workmap" }), false);
  assert.ok(["ready-to-build", "building", "built"].every((status) => handedOver({ status })));
  assert.equal(handedOver(null), false);
});

test("tasks can be ticked, unticked and added without duplicates", () => {
  let a = answers({ tasks: [task("Send quotes")] });
  a = { ...a, ...toggleTask(a, "Send quotes") };
  assert.equal(a.tasks[0].ticked, false);
  // Adding an offered task ticks it again instead of adding it twice.
  a = { ...a, ...addTask(a, "  send QUOTES ") };
  assert.deepEqual(a.tasks.map((t) => [t.title, t.ticked]), [["Send quotes", true]]);
  assert.deepEqual(addTask(a, "Send quotes"), {});
  assert.deepEqual(addTask(a, "   "), {});
  a = { ...a, ...addTask(a, "Plan the  week’s fits") };
  assert.deepEqual(a.tasks[1], task("Plan the week’s fits", { source: "Added by you" }));
});

test("records are suggested from tools and the tasks that name them", () => {
  assert.deepEqual(taskRecordNames("Visit, measure and quote new enquiries"), [
    "Enquiries",
    "Quotes",
  ]);
  assert.deepEqual(taskRecordNames("Finalise kitchen designs"), ["Designs"]);
  assert.deepEqual(taskRecordNames("Plan the week"), []);
  const a = prefill(answers(), larkspur());
  const records = suggestedRecords(a);
  assert.deepEqual(names(records), [
    "Contacts",
    "Companies",
    "Deals",
    "Invoices",
    "Payments",
    "Enquiries",
    "Quotes",
    "Designs",
  ]);
  assert.deepEqual(records.find((r) => r.name === "Invoices").sources, [
    "Xero",
    "From your tasks",
  ]);
  // Unticked tasks don't suggest records.
  const unticked = { ...a, ...toggleTask(a, "Finalise kitchen designs") };
  assert.ok(!names(suggestedRecords(unticked)).includes("Designs"));
});

test("a business with no tools or tasks still starts with customers", () => {
  assert.deepEqual(suggestedRecords(answers()), [
    { name: "Customers", sources: [] },
  ]);
});

test("only revenue records are suggested, and they start ticked", () => {
  const a = prefill(answers(), larkspur());
  const records = syncRecords(a);
  assert.ok(names(records).includes("Quotes"));
  const offered = names(recordChoices({ ...a, records }).map((c) => c.record));
  for (const everyday of ["Emails", "Messages", "Meetings", "Documents", "Tasks"])
    assert.ok(!offered.includes(everyday), everyday);
  const design = answers({
    tools: [
      { title: "Figma", summary: "", provider: "figma" },
      { title: "Google Calendar", summary: "", provider: "googlecalendar" },
      { title: "Slack", summary: "", provider: "slack" },
    ],
  });
  assert.deepEqual(names(suggestedRecords(design)), ["Designs", "Customers"]);
});

const shopAnswers = (patch = {}) =>
  answers({
    tools: [
      { title: "Shopify", summary: "", provider: "shopify" },
      { title: "Xero", summary: "", provider: "xero" },
      { title: "Gmail", summary: "", provider: "gmail" },
    ],
    ...patch,
  });

test("unticked records stay unticked and drop out of later steps", () => {
  let a = shopAnswers();
  a = { ...a, records: syncRecords(a) };
  assert.ok(linkQuestionsFor(a.records).some((q) => q.id === "orders-invoices"));
  a = { ...a, ...toggleRecord(a, "Invoices") };
  assert.ok(!names(a.records).includes("Invoices"));
  const ids = linkQuestionsFor(a.records).map((q) => q.id);
  assert.ok(!ids.includes("orders-invoices"));
  assert.ok(!onboardingSteps(a).includes("link:orders-invoices"));
  // Refreshing suggestions keeps it off.
  assert.ok(!names(syncRecords(a)).includes("Invoices"));
  // Ticking it again brings it back.
  a = { ...a, ...toggleRecord(a, "invoices") };
  assert.ok(names(a.records).includes("Invoices"));
  assert.deepEqual(a.untickedRecords, []);
});

test("custom records persist and an offered one is ticked, not duplicated", () => {
  let a = shopAnswers();
  a = { ...a, records: syncRecords(a) };
  a = { ...a, ...addRecord(a, "  Suppliers ") };
  assert.deepEqual(a.customRecords, ["Suppliers"]);
  assert.ok(names(a.records).includes("Suppliers"));
  assert.deepEqual(addRecord(a, "suppliers"), {});
  // Everyday kinds can still be added by hand.
  const emails = addRecord(a, "Emails");
  assert.ok(names(emails.records).includes("Emails"));
  assert.deepEqual(emails.customRecords, ["Suppliers", "Emails"]);
  assert.ok(names(syncRecords(a)).includes("Suppliers"));
  a = { ...a, ...toggleRecord(a, "Suppliers") };
  const choice = recordChoices(a).find((c) => c.record.name === "Suppliers");
  assert.deepEqual([choice.custom, choice.ticked], [true, false]);
  assert.ok(!names(syncRecords(a)).includes("Suppliers"));
});

test("link questions cover pairs of ticked records, at most five", () => {
  const records = ["Customers", "Orders", "Products", "Invoices", "Payments"].map(
    (name) => ({ name, sources: [] }),
  );
  assert.deepEqual(
    linkQuestionsFor(records).map((q) => q.id),
    ["customers-orders", "orders-products", "orders-invoices", "invoices-payments"],
  );
  assert.equal(linkQuestionsFor([{ name: "Orders", sources: [] }]).length, 0);
  // Quotes and jobs have their own question; others link to the hub.
  assert.deepEqual(
    linkQuestionsFor(
      ["Customers", "Quotes", "Jobs", "Emails"].map((name) => ({ name, sources: [] })),
    ).map((q) => q.question),
    [
      "Does an accepted quote become a job?",
      "Can one customer have several emails?",
    ],
  );
});

test("a generated link question reads naturally and can say no link", () => {
  assert.equal(singular("Support tickets"), "support ticket");
  assert.equal(singular("Companies"), "company");
  assert.equal(singular("Addresses"), "address");
  const q = genericLinkQuestion("Customers", "Quotes");
  assert.equal(q.question, "Can one customer have several quotes?");
  const records = ["Customers", "Quotes"].map((name) => ({ name, sources: [] }));
  let a = answers({ records });
  a = { ...a, ...answerLink(a, q.id, "Yes") };
  assert.deepEqual(draftFindings(a).links.map((l) => l.text), [
    "A customer can have many quotes",
  ]);
  a = { ...a, ...answerLink(a, q.id, "They aren’t linked") };
  assert.deepEqual(draftFindings(a).links, []);
});

test("action questions ask who does each ticked task, at most three", () => {
  const a = answers({
    tasks: [task("Send quotes"), task("Plan fits", { ticked: false }), task("Chase payments"), task("Order units"), task("Fit kitchens")],
  });
  const questions = actionQuestionsFor(a);
  assert.deepEqual(
    questions.map((q) => q.question),
    [
      "Who usually does this: Send quotes?",
      "Who usually does this: Chase payments?",
      "Who usually does this: Order units?",
    ],
  );
  assert.deepEqual(
    questions[0].options.map((o) => o.label),
    ["Me", "Someone in the team", "An outside company"],
  );
  assert.equal(choiceForKey("2", questions[0]), "Someone in the team");
  assert.equal(questions[0].from, undefined);
});

test("the screens: tasks and tools, then the big steps, owners, details and records", () => {
  const a = answers({
    records: ["Customers", "Quotes"].map((name) => ({ name, sources: [] })),
    tasks: [task("Send quotes"), task("Chase payments")],
  });
  const steps = onboardingSteps(a);
  assert.deepEqual(steps, [
    "email",
    "learnt",
    "tasks",
    "tools",
    "flow",
    "departments",
    "owners",
    "details",
    "properties",
    "done",
  ]);
  // Link and action questions still share one count where they're used.
  assert.deepEqual(connectPosition("who:send-quotes", a), { index: 2, total: 3 });
  // A step's details screen counts as Fill in the details.
  assert.equal(sidebarIndex("detail:s2"), 7);
  // The email is skipped when Claude Code already has it.
  assert.equal(onboardingSteps(a, { askEmail: false })[0], "learnt");
});

test("a skipped question leaves no answer behind", () => {
  let a = answers({ tasks: [task("Send quotes")] });
  a = { ...a, ...answerOwner(a, "Send quotes", "Me") };
  assert.deepEqual(a.taskOwners, { "Send quotes": "Me" });
  a = { ...a, ...answerOwner(a, "Send quotes", undefined) };
  assert.deepEqual(a.taskOwners, {});
  const records = ["Customers", "Orders", "Products"].map((name) => ({ name, sources: [] }));
  a = { ...a, records };
  a = { ...a, ...answerLink(a, "customers-orders", "Yes, often") };
  a = { ...a, ...answerLink(a, "orders-products", "Yes") };
  a = { ...a, ...answerLink(a, "orders-products", undefined) };
  assert.deepEqual(a.links, { "customers-orders": "Yes, often" });
});

test("every screen maps onto one of the step-list entries", () => {
  assert.equal(sidebarSteps.length, 9);
  const expected = {
    email: 0,
    learnt: 1,
    tasks: 2,
    tools: 3,
    flow: 4,
    departments: 5,
    owners: 6,
    details: 7,
    "detail:s1": 7,
    properties: 8,
    done: 9,
  };
  for (const [step, index] of Object.entries(expected))
    assert.equal(sidebarIndex(step), index, step);
});

test("step-list states follow the current screen", () => {
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => sidebarState("tasks", i)),
    ["done", "done", "current", "upcoming"],
  );
  assert.equal(sidebarState("departments", 5), "current");
  assert.equal(sidebarState("detail:s1", 6), "done");
  assert.ok(sidebarSteps.every((_, i) => sidebarState("done", i) === "done"));
});

test("jumping back to a step lands on its first screen that exists", () => {
  const steps = onboardingSteps(answers(), { askEmail: false });
  // The email was known, so its step resolves to What we learnt.
  assert.equal(firstScreenOf(0, steps), "learnt");
  assert.equal(firstScreenOf(4, steps), "flow");
});

test("the footer: skip on questions, park on a step, Build after the records", () => {
  assert.deepEqual(footerFor("email"), { enterHint: true });
  assert.deepEqual(footerFor("link:customers-orders"), {
    skip: "Not sure, skip",
    noContinue: true,
  });
  assert.equal(footerFor("who:send-quotes").skip, "Not sure, skip");
  assert.equal(footerFor("details").continueLabel, "Check your records");
  assert.deepEqual(footerFor("properties"), {
    skip: "Skip this step",
    continueLabel: "Looks right",
  });
  assert.equal(footerFor("detail:s1").park, true);
  assert.equal(footerFor("flow").continueLabel, "Looks right");
  assert.equal(footerFor("done").hidden, true);
});

test("an email needs an @ and a domain", () => {
  assert.ok(validEmail(" sam@larkspurceramics.example "));
  assert.ok(!validEmail("sam"));
  assert.ok(!validEmail("sam@kitchens"));
  assert.ok(!validEmail(""));
});

test("typed list entries are trimmed, unique and limited", () => {
  assert.deepEqual(addUnique([], "  Spring boots ", 10), ["Spring boots"]);
  const list = ["Spring boots"];
  assert.equal(addUnique(list, "spring BOOTS", 10), list);
  assert.equal(addUnique(list, "   ", 10), list);
  assert.equal(addUnique(list, "Third shop", 1), list);
});

test("the review lists tasks with their owner and tools", () => {
  let a = answers({
    tasks: [task("Send quotes", { tools: ["HubSpot"] }), task("Fit kitchens"), task("Plan", { ticked: false })],
  });
  a = { ...a, ...answerOwner(a, "Send quotes", "Me") };
  a = { ...a, ...answerOwner(a, "Fit kitchens", "An outside company") };
  assert.deepEqual(draftFindings(a).tasks.map(taskSummary), [
    "Send quotes (you, HubSpot)",
    "Fit kitchens (an outside company)",
  ]);
});

test("the brief includes tasks, owners and tools, and questions from records and tasks", () => {
  let a = prefill(answers(), larkspur());
  a = { ...a, records: syncRecords(a) };
  a = { ...a, ...answerOwner(a, "Finalise kitchen designs", "Me") };
  a = { ...a, ...answerOwner(a, "Send invoices and chase payments", "Someone in the team") };
  const brief = mapperBrief(a);
  assert.match(brief.business, /^Larkspur Ceramics\.\nWebsite: larkspurceramics\.example\./);
  assert.match(brief.business, /Set up by: Founder or owner, Kitchen designer\./);
  assert.match(
    brief.business,
    /Tasks: Visit, measure and quote new enquiries \(in HubSpot\); .*Finalise kitchen designs \(done by the person setting up\); Send invoices and chase payments \(done by someone in the team; in Xero\)\./,
  );
  // "From your tasks" isn't a tool.
  assert.match(brief.business, /Enquiries, Quotes, Designs/);
  assert.match(brief.business, /Invoices \(in Xero\)/);
  assert.ok(brief.questions.includes("Which invoices are overdue?"));
  assert.ok(brief.questions.includes("Which quotes haven’t been answered?"));
  assert.ok(brief.questions.includes("Which designs are waiting for sign-off?"));
  // Questions never repeat, and stay within the Mapper's limit.
  assert.equal(new Set(brief.questions).size, brief.questions.length);
  assert.ok(brief.questions.length >= 1 && brief.questions.length <= maxQuestions);
  assert.match(brief.purpose, /Larkspur Ceramics/);
});

test("every ticked task gets a question, and the brief always has one", () => {
  assert.equal(taskQuestion(task("Chase quotes")), "Which quotes haven’t been answered?");
  assert.equal(taskQuestion(task("Plan the week")), "What’s outstanding for “Plan the week”?");
  assert.deepEqual(mapperBrief(answers({ name: "Empty" })).questions, [
    "What needs attention in the business this week?",
  ]);
  const many = answers({
    tasks: Array.from({ length: 14 }, (_, i) => task(`Task ${i}`)),
  });
  assert.equal(mapperBrief(many).questions.length, maxQuestions);
});

test("the final screen counts what was built", () => {
  assert.equal(
    builtSummary("Larkspur Ceramics", {
      departments: 4,
      records: 7,
      processes: 3,
      people: 5,
      tools: 9,
    }),
    "Larkspur Ceramics: 4 departments, 7 kinds of record, 3 processes, 5 people and 9 tools.",
  );
  assert.equal(
    builtSummary("", { departments: 1, records: 1, processes: 1, people: 1, tools: 0 }),
    "Your business: 1 department, 1 kind of record, 1 process, 1 person and 0 tools.",
  );
});

test("revenue records Claude Code found are offered first, with where they came from", () => {
  const a = prefill(answers(), {
    name: "Wonderbly",
    tools: [{ title: "Figma", app: "figma", connected: true }, { title: "Slack", app: "slack" }],
    tasks: [{ title: "Design book pages", tools: ["Figma"] }],
    records: [
      { name: "Books", source: "website" },
      { name: "Orders", source: "Shopify" },
      { name: "Designs", source: "Figma" },
      { name: "Meetings", source: "Google Calendar" },
    ],
  });
  const records = suggestedRecords(a);
  assert.deepEqual(names(records), ["Books", "Orders", "Designs"]);
  assert.deepEqual(records.find((r) => r.name === "Books").sources, ["Your website"]);
  // Figma's own suggestion merges into Claude's, not a second card.
  assert.deepEqual(records.find((r) => r.name === "Designs").sources, ["Figma", "From your tasks"]);
  assert.ok(names(syncRecords(a)).includes("Books"));
});
