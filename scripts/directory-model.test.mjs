import test from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readBrain, sourceRoot, compileBrain } from "./compile-brain.mjs";
import { saveDefinition } from "./write-brain.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), "ctrlstn-directory-"));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const save = (root, request) =>
  saveDefinition({ revision: readBrain(root).revision, ...request }, root);
const toolFields = {
  title: "Returns tool",
  summary: "Test tool definition.",
  url: "https://example.com/returns",
  body: "Instructions maintained once.",
};
test("resource categories round-trip in Markdown without changing IDs or process references", (t) => {
  const root = workspace(t);
  save(root, {
    kind: "tool",
    mode: "create",
    id: "resource-example",
    fields: toolFields,
    processes: ["returns"],
  });
  assert.equal(readBrain(root).tools[0].resourceType, "tool");
  for (const resource_type of ["skill", "asset", "tool"]) {
    save(root, {
      kind: "tool",
      mode: "edit",
      id: "resource-example",
      fields: { resource_type },
    });
    const brain = readBrain(root);
    assert.equal(brain.tools[0].resourceType, resource_type);
    assert.ok(
      brain.processes
        .find((p) => p.id === "returns")
        .tools.includes("resource-example"),
    );
    assert.match(
      readFileSync(join(root, "tools/resource-example.md"), "utf8"),
      new RegExp("resource_type: " + resource_type),
    );
  }
  assert.throws(
    () =>
      save(root, {
        kind: "tool",
        mode: "edit",
        id: "resource-example",
        fields: { resource_type: "unknown" },
      }),
    /resource_type/,
  );
});
const personFields = {
  title: "Example person",
  summary: "A test person.",
  group: "experience",
  role: "Returns specialist",
  email: "person@example.com",
  body: "Responsibilities.",
};
function secondProcess(root) {
  const target = join(root, "processes/other-returns");
  cpSync(join(root, "processes/returns"), target, { recursive: true, filter: withoutLocalState });
  function rewrite(dir) {
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, file.name);
      if (file.isDirectory()) rewrite(path);
      else
        writeFileSync(
          path,
          readFileSync(path, "utf8").replaceAll("returns", "other-returns"),
        );
    }
  }
  rewrite(target);
}
test("one tool supports multiple processes without an authored reverse list", (t) => {
  const root = workspace(t);
  secondProcess(root);
  save(root, {
    kind: "tool",
    mode: "create",
    id: "test-tool",
    fields: toolFields,
    processes: ["returns", "other-returns"],
  });
  let brain = readBrain(root);
  assert.equal(brain.tools.length, 1);
  assert.equal(
    brain.processes.filter((p) => p.tools.includes("test-tool")).length,
    2,
  );
  const raw = readFileSync(join(root, "tools/test-tool.md"), "utf8");
  assert.match(raw, /kind: tool/);
  assert.doesNotMatch(raw, /processes:/);
  assert.ok(
    brain.index.some(
      (d) => d.kind === "tool" && d.path === "tools/test-tool.md",
    ),
  );
  save(root, {
    kind: "tool",
    mode: "edit",
    id: "test-tool",
    fields: { title: "Updated returns tool" },
    processes: ["other-returns"],
  });
  brain = readBrain(root);
  assert.deepEqual(brain.processes.find((p) => p.id === "returns").tools, []);
  assert.deepEqual(
    brain.processes.find((p) => p.id === "other-returns").tools,
    ["test-tool"],
  );
  assert.equal(brain.tools[0].body, toolFields.body);
  save(root, {
    kind: "process",
    mode: "edit",
    id: "returns",
    fields: { tools: ["test-tool"] },
  });
  assert.equal(
    readBrain(root).processes.filter((p) => p.tools.includes("test-tool"))
      .length,
    2,
  );
});
test("people persist their group and can move without duplicating group membership", (t) => {
  const root = workspace(t);
  save(root, {
    kind: "person",
    mode: "create",
    id: "test-person",
    fields: personFields,
  });
  let brain = readBrain(root);
  assert.equal(brain.people[0].group, "experience");
  assert.ok(existsSync(join(root, "people/test-person.md")));
  assert.ok(
    brain.index.some((d) => d.id === "test-person" && d.kind === "person"),
  );
  save(root, {
    kind: "person",
    mode: "edit",
    id: "test-person",
    fields: { group: "supply", role: "Stock lead" },
  });
  brain = readBrain(root);
  assert.equal(brain.people.length, 1);
  assert.equal(brain.people[0].group, "supply");
  assert.equal(brain.people[0].email, personFields.email);
  assert.equal(brain.people[0].body, personFields.body);
});
test("invalid group, process and tool references leave the original files unchanged", (t) => {
  const root = workspace(t),
    initial = readBrain(root).revision;
  assert.throws(
    () =>
      save(root, {
        kind: "person",
        mode: "create",
        id: "bad-person",
        fields: { ...personFields, group: "missing" },
      }),
    /unknown group/,
  );
  assert.throws(
    () =>
      save(root, {
        kind: "tool",
        mode: "create",
        id: "bad-tool",
        fields: toolFields,
        processes: ["missing"],
      }),
    /existing processes/,
  );
  assert.throws(
    () =>
      save(root, {
        kind: "process",
        mode: "edit",
        id: "returns",
        fields: { tools: ["missing"] },
      }),
    /unknown tool/,
  );
  assert.equal(readBrain(root).revision, initial);
  assert.equal(existsSync(join(root, "tools/bad-tool.md")), false);
});
test("tool links reject executable URLs and embedded credentials; invalid email is rejected", (t) => {
  const root = workspace(t);
  for (const url of [
    "javascript:alert(1)",
    "https://user:secret@example.com",
    "not a URL",
  ])
    assert.throws(
      () =>
        save(root, {
          kind: "tool",
          mode: "create",
          id: "bad-url",
          fields: { ...toolFields, url },
        }),
      /HTTP\(S\)/,
    );
  assert.throws(
    () =>
      save(root, {
        kind: "person",
        mode: "create",
        id: "bad-email",
        fields: { ...personFields, email: "invalid" },
      }),
    /valid email/,
  );
});
test("removing a referenced tool cannot replace a valid generated snapshot", (t) => {
  const root = workspace(t);
  save(root, {
    kind: "tool",
    mode: "create",
    id: "test-tool",
    fields: toolFields,
    processes: ["returns"],
  });
  const output = join(root, "generated/brain.json");
  compileBrain(root, output);
  const before = readFileSync(output, "utf8");
  rmSync(join(root, "tools/test-tool.md"));
  assert.throws(() => compileBrain(root, output), /unknown tool/);
  assert.equal(readFileSync(output, "utf8"), before);
});
