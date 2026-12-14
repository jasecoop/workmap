import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  decisionPrompt,
  descriptionFromPrompt,
  rulesFromPrompt,
  withPromptFiles,
} from "./prompt-files.mjs";
import { readBrain, sourceRoot } from "../../../scripts/compile-brain.mjs";
import { saveDefinition } from "../../../scripts/write-brain.mjs";
import { withoutLocalState } from "../../../scripts/test-fixtures.mjs";

const lifecycle = () => ({
  version: 1,
  notes: "",
  containers: [
    {
      id: "main",
      title: "Handle a new job",
      parent: null,
      object: null,
      state_property: null,
      notes: "",
      states: [
        { value: "new", label: "New", initial: true, terminal: false },
        { value: "done", label: "Done", initial: false, terminal: true },
      ],
      transitions: [
        {
          id: "book",
          title: "Book it in",
          from: "new",
          to: "done",
          action: null,
          step: null,
          trigger: "manual",
          notes: "",
          instructions: ["Old line"],
          description: "Check the calendar.\nSend the customer a confirmation.",
        },
      ],
      decisions: [
        {
          id: "take",
          at: "new",
          question: "Do we take it on?",
          answers: ["Yes", "No"],
          decided_by: "agent",
          source: "written",
          rules: ["Say Yes inside 30 miles.", "", "Say No to rewiring-only work."],
          ask: { below: 80, who: null },
        },
      ],
    },
  ],
});

test("written rules and descriptions become files; the map keeps paths", () => {
  const { lifecycle: saved, files } = withPromptFiles("new-job", lifecycle());
  const [c] = saved.containers;
  assert.equal(c.transitions[0].file, "instructions/new-job/book-it-in.md");
  assert.equal(c.transitions[0].description, undefined);
  assert.equal(c.transitions[0].instructions, undefined);
  assert.equal(c.decisions[0].file, "decisions/new-job/do-we-take-it-on.md");
  assert.equal(c.decisions[0].rules, undefined);
  assert.deepEqual(
    files.map((f) => f.path),
    ["instructions/new-job/book-it-in.md", "decisions/new-job/do-we-take-it-on.md"],
  );
  const prompt = files[1].text;
  assert.match(prompt, /^# Do we take it on\?/);
  assert.match(prompt, /Answer with one of: Yes, No/);
  // Read back what was written.
  assert.deepEqual(rulesFromPrompt(prompt), [
    "Say Yes inside 30 miles.",
    "Say No to rewiring-only work.",
  ]);
  assert.equal(
    descriptionFromPrompt(files[0].text),
    "Check the calendar.\nSend the customer a confirmation.",
  );
  assert.equal(rulesFromPrompt(decisionPrompt({ question: "Q?", rules: [] })).length, 0);
});

test("a person or another source writes no prompt file", () => {
  const model = lifecycle();
  model.containers[0].decisions[0].decided_by = "person";
  delete model.containers[0].transitions[0].description;
  const { lifecycle: saved, files } = withPromptFiles("new-job", model);
  assert.equal(files.length, 0);
  assert.equal(saved.containers[0].decisions[0].file, undefined);
  assert.deepEqual(saved.containers[0].transitions[0].instructions, ["Old line"]);
});

test("a process save writes its prompt files into the folder", (t) => {
  const root = mkdtempSync(join(tmpdir(), "workmap-prompts-"));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { lifecycle: saved, files } = withPromptFiles("new-job", lifecycle());
  saveDefinition(
    {
      revision: readBrain(root).revision,
      kind: "process",
      mode: "create",
      id: "new-job",
      fields: { title: "Handle a new job", summary: "A test.", lifecycle: saved },
      files,
    },
    root,
  );
  const decision = join(root, "decisions/new-job/do-we-take-it-on.md");
  assert.ok(existsSync(decision));
  assert.match(readFileSync(decision, "utf8"), /How to decide/);
  // The map reads the files back.
  const brain = readBrain(root);
  assert.match(
    brain.stepFiles["new-job"]["main/decision:take"].text,
    /Say Yes inside 30 miles/,
  );
  // Only this process's own folders can be written.
  assert.throws(() =>
    saveDefinition(
      {
        revision: readBrain(root).revision,
        kind: "process",
        mode: "edit",
        id: "new-job",
        fields: {},
        files: [{ path: "processes/returns/process.md", text: "x" }],
      },
      root,
    ),
  );
});
