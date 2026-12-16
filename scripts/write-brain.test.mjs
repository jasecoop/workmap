import test from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
  renameSync,
  symlinkSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readBrain, sourceRoot } from "./compile-brain.mjs";
import { saveDefinition, brainMiddleware } from "./write-brain.mjs";
import { withoutLocalState } from "./test-fixtures.mjs";
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), "ctrlstn-write-test-"));
  cpSync(sourceRoot, root, { recursive: true, filter: withoutLocalState });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
const request = (root, data) =>
  saveDefinition({ revision: readBrain(root).revision, ...data }, root);
const fields = {
  title: "Warehouse",
  summary: "A warehouse location.",
  body: "# Warehouse\n\nAuthored instructions.",
  group: "supply",
  properties: [
    {
      id: "id",
      title: "Warehouse ID",
      type: "text",
      required: true,
      primary_key: true,
    },
    { id: "status", title: "Status", type: "text", required: true },
  ],
};
test("creates and edits all definition kinds, resolves bindings, and persists Markdown", (t) => {
  const root = workspace(t);
  request(root, { kind: "object", mode: "create", id: "warehouse", fields });
  assert.ok(existsSync(join(root, "business-map/objects/warehouse.md")));
  assert.ok(readBrain(root).objects.find((o) => o.id === "warehouse").position);
  request(root, {
    kind: "object",
    mode: "edit",
    id: "warehouse",
    fields: { title: "Stock warehouse" },
  });
  request(root, {
    kind: "local-property",
    mode: "create",
    object: "warehouse",
    id: "capacity",
    fields: { title: "Capacity", type: "number", required: false },
  });
  request(root, {
    kind: "local-property",
    mode: "edit",
    object: "warehouse",
    id: "capacity",
    fields: { title: "Storage capacity", type: "number", required: true },
  });
  request(root, {
    kind: "property",
    mode: "create",
    id: "property.region",
    fields: {
      title: "Region",
      summary: "The business region.",
      body: "Shared definition.",
      data_type: "text",
    },
    attach: { object: "warehouse", id: "region", required: true },
  });
  request(root, {
    kind: "binding",
    mode: "create",
    object: "supplier",
    id: "region",
    ref: "property.region",
    required: false,
  });
  request(root, {
    kind: "property",
    mode: "edit",
    id: "property.region",
    fields: { title: "Operating region" },
  });
  request(root, {
    kind: "local-property",
    mode: "create",
    object: "warehouse",
    id: "supplier_id",
    fields: { title: "Supplier ID", type: "text", required: true },
  });
  request(root, {
    kind: "relationship",
    mode: "create",
    id: "supplier-warehouse",
    fields: {
      title: "uses",
      summary: "Supplier uses a warehouse.",
      body: "Relationship notes.",
      from: "supplier",
      to: "warehouse",
      cardinality: "one-to-many",
      backing: {
        object: "warehouse",
        property: "supplier_id",
        target_object: "supplier",
        target_property: "id",
      },
    },
  });
  request(root, {
    kind: "relationship",
    mode: "edit",
    id: "supplier-warehouse",
    fields: { title: "stores at" },
  });
  request(root, {
    kind: "action",
    mode: "create",
    id: "open-warehouse",
    fields: {
      title: "Open warehouse",
      summary: "Open a warehouse.",
      body: "Requires a review.",
      object: "warehouse",
      review: "human",
      parameters: [],
      preconditions: [{ property: "status", equals: "Closed" }],
      effects: [{ property: "status", set: "Open" }],
      checks: ["Review readiness."],
    },
  });
  request(root, {
    kind: "action",
    mode: "edit",
    id: "open-warehouse",
    fields: { title: "Activate warehouse" },
  });
  const brain = readBrain(root),
    object = brain.objects.find((o) => o.id === "warehouse");
  assert.equal(object.name, "Stock warehouse");
  assert.equal(
    object.properties.find((p) => p.id === "capacity").name,
    "Storage capacity",
  );
  assert.equal(
    object.properties.find((p) => p.id === "region").name,
    "Operating region",
  );
  assert.equal(
    brain.properties.find((p) => p.id === "property.region").usedBy.length,
    2,
  );
  assert.equal(
    brain.relationships.find((r) => r.id === "supplier-warehouse").label,
    "stores at",
  );
  assert.equal(
    brain.actions.find((a) => a.id === "open-warehouse").name,
    "Activate warehouse",
  );
  assert.match(
    readFileSync(join(root, "business-map/objects/warehouse.md"), "utf8"),
    /Authored instructions/,
  );
});
test("invalid changes leave all source files and view positions unchanged", (t) => {
  const root = workspace(t),
    before = readBrain(root);
  assert.throws(
    () =>
      request(root, {
        kind: "object",
        mode: "create",
        id: "broken",
        fields: { ...fields, group: "missing" },
      }),
    /unknown group/,
  );
  assert.equal(existsSync(join(root, "business-map/objects/broken.md")), false);
  assert.equal(readBrain(root).revision, before.revision);
  assert.throws(
    () =>
      request(root, {
        kind: "property",
        mode: "create",
        id: "property.failed",
        fields: { title: "Failed", summary: "Failed", data_type: "bad" },
        attach: { object: "order", id: "new_field" },
      }),
    /unsupported property/,
  );
  assert.equal(readBrain(root).revision, before.revision);
  assert.throws(
    () =>
      request(root, {
        kind: "local-property",
        mode: "edit",
        object: "order",
        id: "status",
        fields: { title: "Status", type: "boolean", required: true },
      }),
    /invalid value for status/,
  );
  assert.equal(readBrain(root).revision, before.revision);
});
test("stale edits, duplicate IDs and path traversal are rejected", (t) => {
  const root = workspace(t),
    revision = readBrain(root).revision;
  request(root, {
    kind: "object",
    mode: "edit",
    id: "order",
    fields: { title: "Sales order" },
  });
  assert.throws(
    () =>
      saveDefinition(
        {
          revision,
          kind: "object",
          mode: "edit",
          id: "order",
          fields: { title: "Stale" },
        },
        root,
      ),
    (e) => e.status === 409,
  );
  assert.throws(
    () =>
      request(root, { kind: "object", mode: "create", id: "order", fields }),
    /already in use/,
  );
  assert.throws(
    () =>
      request(root, {
        kind: "object",
        mode: "create",
        id: "../escape",
        fields,
      }),
    /stable ID/,
  );
  assert.equal(
    readBrain(root).objects.find((o) => o.id === "order").name,
    "Sales order",
  );
});
test("edits preserve unrelated metadata, inline extensions, Markdown body and comments", (t) => {
  const root = workspace(t),
    path = join(root, "business-map/objects/order.md");
  let raw = readFileSync(path, "utf8")
    .replace(
      "schema_version: 1",
      "schema_version: 1 # retained\nx_custom: keep-me",
    )
    .replace("  - id: name", "  - id: name\n    x_property: retain-me");
  writeFileSync(path, raw);
  request(root, {
    kind: "object",
    mode: "edit",
    id: "order",
    fields: { summary: "An updated summary." },
  });
  const result = readFileSync(path, "utf8");
  assert.match(result, /# retained/);
  assert.match(result, /x_custom: keep-me/);
  assert.match(result, /x_property: retain-me/);
  assert.match(result, /This is a concept definition/);
});
test("HTTP middleware rejects cross-origin writes and unsupported methods", () => {
  function status(method, headers) {
    let code = 0;
    brainMiddleware(
      {
        url: "/api/brain/save",
        method,
        headers: { host: "127.0.0.1:5181", ...headers },
      },
      {
        set statusCode(value) {
          code = value;
        },
        setHeader() {},
        end() {},
      },
      () => {},
    );
    return code;
  }
  assert.equal(
    status("POST", {
      origin: "https://example.com",
      "content-type": "application/json",
    }),
    403,
  );
  assert.equal(status("POST", { "content-type": "application/json" }), 403);
  assert.equal(status("GET", {}), 404);
});

test("does not write through a symlink outside the workspace", (t) => {
  const root = workspace(t),
    external = mkdtempSync(join(tmpdir(), "ctrlstn-external-"));
  t.after(() => rmSync(external, { recursive: true, force: true }));
  const source = join(root, "business-map/objects/order.md"),
    target = join(external, "order.md");
  renameSync(source, target);
  symlinkSync(target, source);
  const original = readFileSync(target, "utf8");
  assert.throws(
    () =>
      request(root, {
        kind: "object",
        mode: "edit",
        id: "order",
        fields: { title: "Changed" },
      }),
    /linked files/,
  );
  assert.equal(readFileSync(target, "utf8"), original);
});

test("a property keeps the field it maps to in the tool", (t) => {
  const root = workspace(t);
  request(root, {
    kind: "object",
    mode: "create",
    id: "warehouse",
    fields: {
      ...fields,
      properties: [
        { ...fields.properties[0], tool_field: "location_id" },
        fields.properties[1],
      ],
    },
  });
  const props = () =>
    readBrain(root).objects.find((o) => o.id === "warehouse").properties;
  assert.equal(props()[0].toolField, "location_id");
  assert.equal("toolField" in props()[1], false);
  request(root, {
    kind: "local-property",
    mode: "edit",
    object: "warehouse",
    id: "status",
    fields: { title: "Status", type: "text", required: true, tool_field: "state" },
  });
  assert.equal(props()[1].toolField, "state");
  assert.throws(
    () =>
      request(root, {
        kind: "local-property",
        mode: "edit",
        object: "warehouse",
        id: "status",
        fields: { title: "Status", type: "text", required: true, tool_field: 4 },
      }),
    /tool_field must be text/,
  );
});

test("an area added from the map gets its own file, and people can join it", (t) => {
  const root = workspace(t);
  request(root, {
    kind: "group",
    mode: "create",
    id: "pricing",
    fields: { title: "Pricing", summary: "Added from the map.", body: "", color: "#2563eb", tint: "#eef3fd" },
  });
  request(root, {
    kind: "person",
    mode: "create",
    id: "priya-shah",
    fields: { title: "Priya Shah", summary: "Added from the map.", body: "", group: "pricing", role: "" },
  });
  const brain = readBrain(root);
  assert.equal(brain.groups.find((g) => g.id === "pricing")?.name, "Pricing");
  assert.equal(brain.people.find((p) => p.id === "priya-shah")?.group, "pricing");
});
