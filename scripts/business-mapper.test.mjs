import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  cpSync,
  rmSync,
  readFileSync,
  symlinkSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mapperFixture } from "./fixtures/mapper-fixture.mjs";
import {
  validateOntology,
  parseInput,
  changeSession,
  emptyInput,
} from "../shared/business-mapper.ts";
import { publication, mapperPacket } from "../shared/mapper-publication.mjs";
import { localMapper } from "./mapper-local.mjs";
import { readBrain, sourceRoot } from "./compile-brain.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";

function active() {
  const { input, draft } = mapperFixture();
  let s = {
    company: "example",
    revision: "empty",
    baseRevision: "base",
    input: emptyInput(),
    run: null,
    draft: null,
    published: null,
  };
  s = changeSession(s, "save", { revision: s.revision, input }, "base");
  s = changeSession(s, "start", { revision: s.revision }, "base");
  s = changeSession(
    s,
    "draft",
    { revision: s.revision, run: s.run, draft },
    "base",
  );
  return s;
}
test("draft enforces evidence, identity, references, cardinality, action rules and every question", () => {
  const { input, draft } = mapperFixture();
  assert.equal(validateOntology(draft, input).objects.length, 2);
  for (const [mutate, expected] of [
    [
      (d) => {
        d.evidence[0].excerpt = "Invented evidence";
      },
      /absent/,
    ],
    [
      (d) => {
        d.evidence[0].sourceId = "other-company";
      },
      /unselected/,
    ],
    [
      (d) => {
        d.objects[0].properties[0].required = false;
      },
      /primary key/,
    ],
    [
      (d) => {
        d.objects[0].properties[0].evidence = ["missing"];
      },
      /Unknown evidence/,
    ],
    [
      (d) => {
        d.objects[0].id = d.objects[1].id;
      },
      /duplicate/,
    ],
    [
      (d) => {
        d.links[0].cardinality = "many-to-one";
      },
      /many side/,
    ],
    [
      (d) => {
        d.links[0].backing.target_property = "status";
      },
      /primary key/,
    ],
    [
      (d) => {
        d.actions[0].effects[0].set = "shipped";
      },
      /invalid action value/,
    ],
    [
      (d) => {
        d.actions[0].effects = [{ property: "id", set: "different" }];
      },
      /stable identity/,
    ],
    [
      (d) => {
        d.navigation[0].objects = ["missing"];
      },
      /Unknown object/,
    ],
    [
      (d) => {
        d.competency[0].question = "Other question";
      },
      /every business question/,
    ],
  ]) {
    const bad = structuredClone(draft);
    mutate(bad);
    assert.throws(() => validateOntology(bad, input), expected);
  }
  assert.throws(
    () =>
      parseInput({
        ...input,
        sources: [
          {
            id: "business-brief",
            name: "Spoof",
            kind: "file",
            content: "x",
            tool: "",
          },
        ],
      }),
    /reserved/,
  );
});
test("mapping is explicit and stale input or run responses cannot replace current drafts", () => {
  const s = active();
  assert.throws(
    () =>
      changeSession(
        s,
        "draft",
        { revision: "old", run: s.run, draft: s.draft },
        "base",
      ),
    /session changed/,
  );
  assert.throws(
    () =>
      changeSession(
        s,
        "draft",
        { revision: s.revision, run: "old", draft: s.draft },
        "base",
      ),
    /Start a mapping run/,
  );
  assert.throws(
    () =>
      changeSession(
        s,
        "draft",
        { revision: s.revision, run: s.run, draft: s.draft },
        "new-base",
      ),
    /Business Map changed/,
  );
  const saved = changeSession(
    s,
    "save",
    { revision: s.revision, input: s.input },
    "base",
  );
  assert.equal(saved.run, null);
  assert.equal(saved.draft, null);
  assert.throws(
    () => mapperPacket(saved, { documents: [] }),
    /Start a mapping run/,
  );
});
test("publication creates compiler-compatible Markdown, preserves unrelated content and updates canonical IDs", (t) => {
  const root = mkdtempSync(join(tmpdir(), "mapper-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  const before = readBrain(root),
    { input, draft } = mapperFixture();
  let s = localMapper(root, "test-company");
  s = localMapper(root, "test-company", "save", {
    revision: s.revision,
    input,
  });
  assert.equal(s.run, null);
  s = localMapper(root, "test-company", "start", { revision: s.revision });
  assert.ok(mapperPacket(s, before).schema.properties.objects);
  s = localMapper(root, "test-company", "draft", {
    revision: s.revision,
    run: s.run,
    draft,
  });
  const candidate = localMapper(root, "test-company", "preview");
  assert.equal(
    candidate.changes.filter((c) => c.kind === "property").length,
    4,
  );
  assert.ok(
    candidate.files["business-map/actions/approve-service-job.md"].includes(
      "review: human",
    ),
  );
  assert.throws(
    () =>
      localMapper(root, "test-company", "publish", { revision: s.revision }),
    /Review/,
  );
  const completed = localMapper(root, "test-company", "publish", {
    revision: s.revision,
    reviewed: true,
  });
  assert.ok(completed.published);
  const after = readBrain(root);
  assert.equal(after.objects.length, before.objects.length + 2);
  for (const doc of before.documents)
    assert.equal(
      after.documents.find((d) => d.source === doc.source).raw,
      doc.raw,
    );
  assert.equal(
    after.actions.find((a) => a.id === "approve-service-job").effects[0].set,
    "approved",
  );
  assert.ok(existsSync(join(root, `business-mapper/${s.run}/report.md`)));
  assert.throws(
    () =>
      localMapper(root, "test-company", "publish", {
        revision: completed.revision,
        reviewed: true,
      }),
    /unpublished/,
  );
  let second = localMapper(root, "test-company", "start", {
    revision: completed.revision,
  });
  draft.objects[0].summary = "A maintained machine with stable identity.";
  draft.objects[0].primary = false;
  second = localMapper(root, "test-company", "draft", {
    revision: second.revision,
    run: second.run,
    draft,
  });
  const revised = localMapper(root, "test-company", "preview");
  assert.ok(revised.changes.every((c) => c.operation === "update"));
  localMapper(root, "test-company", "publish", {
    revision: second.revision,
    reviewed: true,
  });
  assert.equal(
    readBrain(root).objects.find((o) => o.id === "machine").primary,
    false,
  );
  assert.equal(readBrain(root).objects.length, after.objects.length);
  assert.ok(
    readFileSync(
      join(root, "business-map/objects/machine.md"),
      "utf8",
    ).includes("primary: false"),
  );
});
test("blocking questions, incompatible updates and symlink paths cannot produce partial publication", (t) => {
  const root = mkdtempSync(join(tmpdir(), "mapper-safe-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  const brain = readBrain(root),
    s = { ...active(), baseRevision: brain.revision };
  s.draft.questions.push({
    question: "Confirm approval authority.",
    blocking: true,
  });
  assert.throws(() => publication(s, brain), /blocking questions/);
  s.draft.questions.pop();
  s.draft.objects[0].id = "returns";
  assert.throws(() => publication(s, brain));
  const escape = mkdtempSync(join(tmpdir(), "mapper-escape-"));
  t.after(() => rmSync(escape, { recursive: true, force: true }));
  mkdirSync(join(root, ".control-station"), { recursive: true });
  symlinkSync(escape, join(root, ".control-station/mapper"));
  assert.throws(() => localMapper(root, "test"), /Symlink/);
  assert.equal(existsSync(join(escape, "session.json")), false);
});
