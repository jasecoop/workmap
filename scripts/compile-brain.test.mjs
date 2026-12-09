import test from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parse, stringify } from "yaml";
import { compileBrain, readBrain, sourceRoot } from "./compile-brain.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), "ctrlstn-brain-"));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
function edit(root, path, fn) {
  const file = join(root, "business-map", path),
    raw = readFileSync(file, "utf8");
  const parts = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const data = parse(parts[1]);
  fn(data);
  writeFileSync(file, `---\n${stringify(data)}---\n${parts[2]}`);
}
test("Markdown produces one shared property definition and reverse usage without duplicate object lists", () => {
  const brain = readBrain();
  assert.equal(brain.objects.length, 9);
  assert.equal(brain.relationships.length, 8);
  assert.equal(brain.actions.length, 2);
  const sku = brain.properties.find((p) => p.id === "property.sku-id");
  assert.deepEqual(
    new Set(sku.usedBy.map((use) => use.object)),
    new Set(["sku", "inventory", "order-line"]),
  );
  assert.equal(brain.properties.filter((p) => p.name === "Status").length, 3);
  assert.equal(
    brain.objects.reduce((sum, o) => sum + o.properties.length, 0),
    42,
  );
  assert.deepEqual(brain, readBrain());
});
test("changing Markdown updates the compiled page data and matching agent index revision", (t) => {
  const root = workspace(t),
    output = join(root, "compiled/brain.json");
  const initial = compileBrain(root, output);
  edit(root, "relationships/product-sku.md", (d) => {
    d.title = "has sellable variants";
  });
  const changed = compileBrain(root, output);
  assert.notEqual(changed.revision, initial.revision);
  assert.equal(
    changed.relationships.find((r) => r.id === "product-sku").label,
    "has sellable variants",
  );
  const index = JSON.parse(
    readFileSync(join(root, "compiled/agent-index.json"), "utf8"),
  );
  assert.equal(index.revision, changed.revision);
  assert.equal(
    index.entries.find((d) => d.id === "product-sku").title,
    "has sellable variants",
  );
});
test("invalid references cannot replace the last valid snapshot", (t) => {
  const root = workspace(t),
    output = join(root, "compiled/brain.json");
  compileBrain(root, output);
  const previous = readFileSync(output, "utf8");
  edit(root, "relationships/product-sku.md", (d) => {
    d.to = "missing";
  });
  assert.throws(
    () => compileBrain(root, output),
    /product-sku.md: unknown object reference missing/,
  );
  assert.equal(readFileSync(output, "utf8"), previous);
});
for (const [name, path, mutate, pattern] of [
  [
    "duplicate IDs",
    "objects/sku.md",
    (d) => {
      d.id = "product";
    },
    /duplicate ID product/,
  ],
  [
    "unresolved shared property",
    "objects/sku.md",
    (d) => {
      d.properties[0].ref = "property.missing";
    },
    /unknown property reference/,
  ],
  [
    "shared meaning overrides",
    "objects/sku.md",
    (d) => {
      d.properties[0].type = "number";
    },
    /cannot override type/,
  ],
  [
    "wrong backing field",
    "relationships/line-sku.md",
    (d) => {
      d.backing.property = "missing";
    },
    /unknown property/,
  ],
  [
    "wrong cardinality direction",
    "relationships/line-sku.md",
    (d) => {
      d.cardinality = "one-to-many";
    },
    /backing field must belong/,
  ],
  [
    "action referring to missing field",
    "actions/approve-return.md",
    (d) => {
      d.effects[0].property = "missing";
    },
    /unknown property/,
  ],
  [
    "wrong action value type",
    "actions/release-order.md",
    (d) => {
      d.effects[0].set = 12;
    },
    /invalid value for status/,
  ],
  [
    "unsupported schema",
    "actions/release-order.md",
    (d) => {
      d.schema_version = 2;
    },
    /unsupported schema_version/,
  ],
])
  test(`rejects ${name}`, (t) => {
    const root = workspace(t);
    edit(root, path, mutate);
    assert.throws(() => readBrain(root), pattern);
  });
