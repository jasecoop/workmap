import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readBrain, sourceRoot } from "./compile-brain.mjs";
import { saveDefinition } from "./write-brain.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";
import {
  answer,
  changedFields,
  createFields,
  dismiss,
  draftFrom,
  lines,
  openQuestions,
  removeCard,
  slugId,
} from "../src/features/processes/process-details-model.ts";

function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), "workmap-details-"));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const edit = (root, fields) =>
  saveDefinition(
    { revision: readBrain(root).revision, mode: "edit", kind: "process", id: "returns", fields },
    root,
  );

test("guidance is saved as a YAML list and reads back one point per line", (t) => {
  const root = workspace(t);
  edit(root, { prerequisites: ["Match the order line", "Check the date"] });
  const raw = readFileSync(join(root, "processes/returns/process.md"), "utf8");
  assert.match(raw, /prerequisites:\n {2}- Match the order line\n {2}- Check the date\n/);
  const process = readBrain(root).processes.find((p) => p.id === "returns");
  assert.deepEqual(lines(process.prerequisites), ["Match the order line", "Check the date"]);
  // An older paragraph still reads as one line.
  assert.equal(lines(process.exceptions).length, 1);
  assert.throws(() => edit(root, { controls: ["ok", 3] }), /list of text/);
});

test("open questions are answered in the file, and links on suppliers are checked", (t) => {
  const root = workspace(t);
  edit(root, {
    open_questions: [
      { id: "q1", question: "Before or after inspection?", for: null, answer: "After", answered_at: "2026-12-07" },
    ],
  });
  const process = readBrain(root).processes.find((p) => p.id === "returns");
  assert.deepEqual(process.open_questions[0], {
    id: "q1",
    question: "Before or after inspection?",
    for: null,
    answer: "After",
    answered_at: "2026-12-07",
  });
  assert.throws(
    () => edit(root, { open_questions: [{ id: "q", question: "Who?", for: "nobody" }] }),
    /unknown person nobody/,
  );
  const sipoc = structuredClone(process.sipoc);
  sipoc.suppliers[0].tool = "missing-tool";
  assert.throws(() => edit(root, { sipoc }), /unknown tool missing-tool/);
  sipoc.suppliers[0] = { ...sipoc.suppliers[0], tool: undefined, group: "supply" };
  delete sipoc.suppliers[0].tool;
  edit(root, { sipoc });
  assert.equal(readBrain(root).processes.find((p) => p.id === "returns").sipoc.suppliers[0].group, "supply");
});

test("the details page saves only what changed, and answers the legacy question", () => {
  const brain = readBrain();
  const initial = draftFrom(brain.processes.find((p) => p.id === "returns"));
  assert.deepEqual(changedFields(initial, initial), {});
  const edited = { ...initial, controls: [...initial.controls, "Keep the receipt"] };
  assert.deepEqual(Object.keys(changedFields(edited, initial)), ["controls"]);

  assert.equal(openQuestions(initial).length, 1);
  const answered = answer(initial, "", "After inspection", "2026-12-07");
  assert.equal(answered.clarification, "");
  assert.equal(answered.open_questions[0].answer, "After inspection");
  assert.equal(openQuestions(answered).length, 0);
  assert.deepEqual(
    Object.keys(changedFields(answered, initial)).sort(),
    ["clarification", "open_questions"],
  );
  assert.equal(openQuestions(dismiss(initial, "")).length, 0);

  const without = removeCard(initial, "suppliers", "customer-source");
  assert.ok(without.sipoc.inputs.every((c) => !c.supplied_by.includes("customer-source")));
});

test("a new workflow's file holds only what was filled in", () => {
  const draft = { ...draftFrom({ title: "", summary: "", trigger: { description: "" }, owner: null, sipoc: { suppliers: [], inputs: [], outputs: [], customers: [] } }), title: "Quote a new customer" };
  assert.deepEqual(Object.keys(createFields(draft)).sort(), ["sipoc", "summary", "title", "trigger"]);
  assert.equal(slugId("Quote a new customer!", ["quote-a-new-customer"]), "quote-a-new-customer-2");
  assert.equal(slugId("123 go", []), "item-123-go");
});
