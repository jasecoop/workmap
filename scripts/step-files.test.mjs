import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readBrain } from "./compile-brain.mjs";
import { memoryStore } from "./workspace-store.mjs";
import {
  backgroundFiles,
  fileHash,
  insideFolder,
  processSteps,
  readStepFiles,
  stepOutputs,
} from "./step-files.mjs";

const starter = new URL("../_templates/company-agent/", import.meta.url);

const stage = `# Stage 01: Research

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| User | (conversation) | Topic | The starting point |
| Reference | \`references/voice.md\` | "Voice Rules" section | Tone guidance |
| Core | \`/_core/RULES.md\` | Full file | The rules |
| Previous stage | \`../00-intake/output/\` | Full file | Earlier work |

## Process

1. Read the **topic**
2. Write the brief
   - with the voice rules
3. Save to \`output/\`

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Brief | \`output/brief.md\` | Markdown |
`;

const processFile = (transition, container = "") => `---
schema_version: 1
id: process.research
kind: process
title: Research
summary: Research a topic.
status: draft
owner: null
updated: 2026-12-12
sources: []
definition_stage: discovery
process_role: process
group: null
object: null
state_property: null
related_objects: []
people: []
tools: []
entry: null
steps: []
transitions: []
sipoc:
  suppliers: []
  inputs: []
  outputs: []
  customers: []
trigger:
  kind: manual
  description: Someone asks.
lifecycle:
  version: 1
  notes: ""
  containers:
    - id: research
      title: Research
      parent: null
      object: null
      state_property: null
      notes: ""
      states:
        - { value: asked, label: Asked, initial: true, terminal: false }
        - { value: done, label: Done, initial: false, terminal: true }
      transitions:
        - id: write
          title: Write the brief
          from: asked
          to: done
          trigger: manual
          action: null
          step: null
          notes: ""
${transition}
${container}
---
Research a topic.
`;

function folder(transition, container = "") {
  const root = mkdtempSync(join(tmpdir(), "workmap-step-files-"));
  cpSync(starter, root, { recursive: true });
  const skill = join(root, "skills/research");
  mkdirSync(join(skill, "stages/01-research/references"), { recursive: true });
  mkdirSync(join(skill, "_core"), { recursive: true });
  writeFileSync(join(skill, "stages/01-research/CONTEXT.md"), stage);
  writeFileSync(join(skill, "stages/01-research/references/voice.md"), "# Voice\n");
  writeFileSync(join(skill, "_core/RULES.md"), "# Rules\n");
  mkdirSync(join(root, "processes/research"), { recursive: true });
  writeFileSync(join(root, "processes/research/process.md"), processFile(transition, container));
  return root;
}

const path = "skills/research/stages/01-research/CONTEXT.md";

test("a summary made from the current file is fresh, and one from an older file is stale", () => {
  const hash = fileHash(stage);
  for (const [of, state] of [
    [hash, "fresh"],
    ["0123456789ab", "stale"],
  ]) {
    const root = folder(`          file: ${path}
          summary:
            text: Write a short brief.
            points: [Read the topic, Write it]
            of: "${of}"
            by: Claude Code`);
    try {
      const info = readBrain(root).stepFiles["process.research"]["research/write"];
      assert.equal(info.path, path);
      assert.equal(info.hash, hash);
      assert.equal(info.summary, state);
      assert.match(info.text, /^# Stage 01/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("a step without a summary still shows its file and Process steps", () => {
  const root = folder(`          file: ${path}`);
  try {
    const info = readBrain(root).stepFiles["process.research"]["research/write"];
    assert.equal(info.summary, "none");
    assert.deepEqual(info.steps, ["Read the topic", "Write the brief", "Save to output/"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("background files come from the Inputs table, resolved inside the folder", () => {
  const root = folder(`          file: ${path}`);
  try {
    const info = readBrain(root).stepFiles["process.research"]["research/write"];
    assert.deepEqual(
      info.background.map((b) => [b.path, b.exists, b.why, b.scope]),
      [
        ["skills/research/stages/01-research/references/voice.md", true, "Tone guidance", '"Voice Rules" section'],
        ["skills/research/_core/RULES.md", true, "The rules", "Full file"],
        ["skills/research/stages/00-intake/output", false, "Earlier work", "Full file"],
      ],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a step's file must exist inside the folder", () => {
  for (const [file, message] of [
    ["skills/research/missing.md", /was not found in the folder/],
    ["../outside.md", /must be a path inside the folder/],
  ]) {
    const root = folder(`          file: ${file}`);
    try {
      assert.throws(() => readBrain(root), message);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("a summary needs a file and a fingerprint", () => {
  for (const [transition, message] of [
    [`          summary: { text: Hi, of: "0123456789ab" }`, /needs a file/],
    [`          file: ${path}\n          summary: { text: Hi }`, /needs of/],
  ]) {
    const root = folder(transition);
    try {
      assert.throws(() => readBrain(root), message);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("paths outside the folder are refused, and parsing needs no folder", () => {
  assert.equal(insideFolder("/a/b", "../c.md"), null);
  assert.equal(insideFolder("/a/b", "/etc/passwd"), null);
  assert.equal(insideFolder("/a/b", "c/d.md"), "c/d.md");
  assert.deepEqual(processSteps("# No process here\n"), []);
  assert.deepEqual(backgroundFiles(memoryStore(), "x.md", "No inputs"), []);
});

const skill = `# Positioning

## Phase 1. What's being sold

Write the fact sheet. Run the interview in \`references/frameworks.md\` with the owner.

## Phase 2. Read the market

1. Find 3 competitors
2. Read their reviews

Load \`\${CLAUDE_SKILL_DIR}/../shared/format.md\` for the layout. Save to \`./brand/positioning.md\`.

### Evidence pack

One per competitor.

## Output

Present it.
`;

test("a step can follow one section of a file, fingerprinted on that section", () => {
  const root = folder(`          file: skills/research/SKILL.md#Phase 2`);
  try {
    mkdirSync(join(root, "skills/research/references"), { recursive: true });
    mkdirSync(join(root, "skills/shared"), { recursive: true });
    writeFileSync(join(root, "skills/research/SKILL.md"), skill);
    writeFileSync(join(root, "skills/research/references/frameworks.md"), "# F\n");
    writeFileSync(join(root, "skills/shared/format.md"), "# Format\n");
    const info = readBrain(root).stepFiles["process.research"]["research/write"];
    assert.equal(info.path, "skills/research/SKILL.md");
    assert.equal(info.section, "Phase 2");
    assert.match(info.text, /^## Phase 2\. Read the market/);
    assert.match(info.text, /### Evidence pack/);
    assert.doesNotMatch(info.text, /Output|Phase 1/);
    assert.equal(info.hash, fileHash(info.text));
    assert.deepEqual(info.steps, ["Find 3 competitors", "Read their reviews"]);
    // Files the section names: the one that exists, with its sentence; the
    // output it writes isn't background.
    assert.deepEqual(
      info.background.map((b) => [b.path, b.why]),
      [["skills/shared/format.md", "Load ${CLAUDE_SKILL_DIR}/../shared/format.md for the layout."]],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a missing section is refused", () => {
  const root = folder(`          file: skills/research/SKILL.md#Phase 9`);
  try {
    writeFileSync(join(root, "skills/research/SKILL.md"), skill);
    assert.throws(() => readBrain(root), /no heading starting “Phase 9”/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a step's outputs come from its Outputs table, or the files its text says it writes", () => {
  assert.deepEqual(
    stepOutputs(memoryStore(), "s/01/CONTEXT.md", stage).map((o) => [o.path, o.artifact, o.format]),
    [["s/01/output/brief.md", "Brief", "Markdown"]],
  );
  assert.deepEqual(
    stepOutputs(memoryStore(), "s/SKILL.md", skill + "\nOn selection, write `./brand/positioning.md`.\n").map((o) => [o.path, o.project]),
    [["brand/positioning.md", true]],
  );
});

test("an input is joined to the earlier step that writes it", () => {
  const root = mkdtempSync(join(tmpdir(), "workmap-handover-"));
  try {
    const at = (p, text) => {
      mkdirSync(join(root, p, ".."), { recursive: true });
      writeFileSync(join(root, p), text);
    };
    at("s/01/CONTEXT.md", "## Outputs\n\n| Artifact | Location | Format |\n|---|---|---|\n| Map | `output/map.md` | Markdown |\n");
    at("s/02/CONTEXT.md", "## Inputs\n\n| Source | File | Why |\n|---|---|---|\n| Previous | `../01/output/map.md` | The map |\n| Rules | `rules.md` | Rules |\n");
    at("s/02/rules.md", "# Rules\n");
    const step = (id, file) => ({ id, title: id, file });
    const files = readStepFiles(root, [
      { id: "p", lifecycle: { containers: [{ id: "c", transitions: [step("one", "s/01/CONTEXT.md"), step("two", "s/02/CONTEXT.md")] }] } },
    ]).p;
    assert.deepEqual(files["c/one"].outputs[0].usedBy, [{ process: "p", key: "c/two", title: "two" }]);
    const [handed, background] = files["c/two"].background;
    assert.deepEqual(handed.from, [{ process: "p", key: "c/one", title: "one" }]);
    assert.deepEqual(background.from, []);
    assert.equal(background.exists, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a decision asks one question at a state, answered by the steps leaving it", () => {
  const decision = (extra = "") => `      decisions:
        - id: kind
          at: asked
          question: Is it urgent?
          decided_by: agent
          from: The request${extra}`;
  const ok = folder(`          when: "Yes"
          default: true`, decision());
  try {
    const c = readBrain(ok).processes.find((p) => p.id === "process.research").lifecycle.containers[0];
    assert.equal(c.decisions[0].question, "Is it urgent?");
    assert.equal(c.transitions[0].when, "Yes");
  } finally {
    rmSync(ok, { recursive: true, force: true });
  }
  for (const [transition, container, message] of [
    ["", decision().replace("at: asked", "at: done"), /can't be at a completion state/],
    ["", decision().replace("at: asked", "at: nowhere"), /unknown state nowhere/],
    ["", decision("\n          who: nobody"), /unknown agent nobody/],
    ["", decision("\n          answers: [Yes, Yes]"), /duplicate answer/],
    [`          default: true\n          optional: true`, "", /both the default path and optional/],
    ["", decision("\n          summary: { text: Hi, of: \"0123456789ab\" }"), /needs a file to be made from/],
  ]) {
    const root = folder(transition, container);
    try {
      assert.throws(() => readBrain(root), message);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("a decision can follow a file, read like a step's", () => {
  const root = folder(
    `          when: "Yes"`,
    `      decisions:
        - id: kind
          at: asked
          question: Is it urgent?
          file: ${path}#Process`,
  );
  try {
    const info = readBrain(root).stepFiles["process.research"]["research/decision:kind"];
    assert.equal(info.section, "Process");
    assert.equal(info.summary, "none");
    assert.deepEqual(info.steps, ["Read the topic", "Write the brief", "Save to output/"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a new decision can wait for a state, with its answers ready to drag", () => {
  const root = folder(
    "",
    `      decisions:
        - id: kind
          at: null
          question: Is it urgent?
          answers: ["Yes", "No"]`,
  );
  try {
    const c = readBrain(root).processes.find((p) => p.id === "process.research").lifecycle.containers[0];
    assert.deepEqual(c.decisions[0].answers, ["Yes", "No"]);
    assert.ok(c.issues.some((i) => /Connect a state into “Is it urgent\?”/.test(i)));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
