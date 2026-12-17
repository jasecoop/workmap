// Save one definition (an object, a process, a tool…) from the app's forms.
// Works on any store, so the local app and Workmap Cloud save the same way.
import { parseDocument, stringify } from "yaml";
import { readWorkspace } from "./read-brain.mjs";
import { readableStatePath, resourceFolder, statePath, workspacePath, workspaceLayout } from "./workspace-layout.mjs";
import { rebaseLink, rebaseMarkdownLinks } from "./markdown-paths.mjs";
import { cleanPath, overlayStore, storeOf } from "./workspace-store.mjs";

const folders = {
  agent: "_shared/agents/profiles",
  tool: "tools",
  person: "people",
  group: "groups",
  process: "processes",
  "process-step": "steps",
  object: "objects",
  property: "properties",
  relationship: "relationships",
  action: "actions",
  source: "intelligence/sources",
};
const allowed = {
  agent: ["title", "summary", "body", "group", "processes", "tools", "owner", "status"],
  tool: ["title", "summary", "body", "url", "resource_type"],
  person: ["title", "summary", "body", "group", "role", "email"],
  group: ["title", "summary", "body", "color", "tint"],
  process: [
    "title",
    "summary",
    "body",
    "owner",
    "purpose",
    "trigger",
    "prerequisites",
    "exceptions",
    "controls",
    "clarification",
    "open_questions",
    "sipoc",
    "transitions",
    "tools",
    "lifecycle",
    "process_role",
    "group",
  ],
  "process-step": [
    "title",
    "summary",
    "body",
    "responsible",
    "inputs",
    "outputs",
    "evidence",
  ],
  object: ["title", "summary", "body", "group", "properties"],
  property: ["title", "summary", "body", "data_type", "options", "unit"],
  relationship: [
    "title",
    "summary",
    "body",
    "from",
    "to",
    "cardinality",
    "backing",
  ],
  action: [
    "title",
    "summary",
    "body",
    "object",
    "review",
    "parameters",
    "preconditions",
    "effects",
    "checks",
  ],
  source: ["title", "summary", "body", "object", "primary", "also", "suggested"],
};
const fail = (message, status = 400) => {
  const error = new Error(message);
  error.status = status;
  throw error;
};
const identifier = (id) => {
  if (typeof id !== "string" || !/^[a-z][a-z0-9.-]{0,99}$/.test(id))
    fail(
      "Use a stable ID starting with a letter, with lowercase letters, numbers, dots or hyphens.",
    );
  return id;
};
const fieldIdentifier = (id) => {
  if (typeof id !== "string" || !/^[a-z][a-z0-9_.-]{0,99}$/.test(id))
    fail("Use a field ID starting with a lowercase letter.");
  return id;
};
export function saveDefinition(request, root, { onWrite } = {}) {
  const store = storeOf(root);
  const current = readWorkspace(store);
  if (request.revision !== current.revision)
    fail(
      "The Markdown has changed since this form opened. Reload the latest definition before saving; your draft has been kept.",
      409,
    );
  if (!["create", "edit"].includes(request.mode)) fail("Invalid save mode.");
  if (request.kind === "process-step" && request.mode !== "edit")
    fail(
      "Create process steps in the owning process Markdown; standalone step creation is not supported.",
    );
  // Edits are staged on top of the folder and only written once the whole
  // folder still compiles with them.
  const stage = overlayStore(store);
  const changed = new Map();
  {
    function write(relative, raw) {
      stage.write(cleanPath(relative), raw);
      changed.set(relative, raw);
    }
    function updateDoc(doc, patch) {
      const raw = stage.read(doc.source),
        match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
      const yaml = parseDocument(match[1]);
      for (const [key, value] of Object.entries(patch))
        if (key !== "body") yaml.set(key, value);
      yaml.set("updated", new Date().toISOString().slice(0, 10));
      write(
        doc.source,
        `---\n${yaml.toString()}---\n${"body" in patch ? `\n${patch.body.trim()}\n` : match[2]}`,
      );
    }
    const findObject = (id) => {
      const doc = current.documents.find(
        (d) => d.id === id && d.kind === "object",
      );
      if (!doc) fail("Choose an existing object.");
      return doc;
    };
    function bind(objectId, binding, mode) {
      fieldIdentifier(binding.id);
      const doc = findObject(objectId);
      const index = doc.properties.findIndex((p) => p.id === binding.id);
      if (mode === "create" && index !== -1)
        fail(`${doc.title} already has a property with ID ${binding.id}.`);
      if (mode === "edit" && index === -1)
        fail("Property no longer exists.", 409);
      const properties = structuredClone(doc.properties);
      if (index === -1) properties.push(binding);
      else properties[index] = { ...properties[index], ...binding };
      updateDoc(doc, { properties });
    }
    let savedId = request.id;
    if (request.kind === "local-property") {
      const object = findObject(request.object);
      const propertyId = fieldIdentifier(request.id);
      const fields = request.fields ?? {};
      const old = object.properties.find((p) => p.id === propertyId);
      if (old?.ref)
        fail(
          "This property uses a shared definition. Edit the shared definition instead.",
        );
      bind(
        object.id,
        {
          ...(old ?? {}),
          id: propertyId,
          title: fields.title,
          type: fields.type,
          description: fields.description ?? "",
          required: fields.required,
          primary_key: fields.primary_key ?? false,
          ...(fields.options !== undefined ? { options: fields.options } : {}),
          ...(fields.unit !== undefined ? { unit: fields.unit } : {}),
          ...(fields.tool_field !== undefined
            ? { tool_field: fields.tool_field }
            : {}),
        },
        request.mode,
      );
      savedId = `${object.id}.${propertyId}`;
    } else if (request.kind === "binding") {
      if (request.mode !== "create")
        fail("Use the object editor to edit existing bindings.");
      const shared = current.documents.find(
        (d) => d.id === request.ref && d.kind === "property",
      );
      if (!shared) fail("Choose an existing shared property.");
      bind(
        request.object,
        {
          id: fieldIdentifier(request.id),
          ref: shared.id,
          required: !!request.required,
          primary_key: false,
        },
        "create",
      );
      savedId = shared.id;
    } else {
      if (!folders[request.kind]) fail("Unsupported definition kind.");
      identifier(request.id);
      const existing = current.documents.find((d) => d.id === request.id);
      if (request.mode === "create" && existing)
        fail("That ID is already in use.");
      if (
        request.mode === "edit" &&
        (!existing || existing.kind !== request.kind)
      )
        fail("Definition no longer exists.", 409);
      const patch = {};
      for (const key of allowed[request.kind])
        if (Object.hasOwn(request.fields ?? {}, key))
          patch[key] = request.fields[key];
      if ("body" in patch && typeof patch.body !== "string")
        fail("Body must be Markdown text.");
      if (request.kind === "object" && patch.properties) {
        if (!Array.isArray(patch.properties))
          fail("Properties must be a list.");
        patch.properties = patch.properties.map((p) => {
          fieldIdentifier(p.id);
          const old = existing?.properties.find((old) => old.id === p.id) ?? {};
          const merged = { ...old, ...p };
          if (merged.ref)
            for (const key of [
              "title",
              "type",
              "description",
              "options",
              "unit",
            ])
              delete merged[key];
          else delete merged.ref;
          return merged;
        });
      }
      if (request.kind === "source" && existing && "object" in patch && patch.object !== existing.object)
        fail("A source file belongs to one object.");
      if (existing) {
        updateDoc(existing, patch);
        if (request.kind === "tool" && workspaceLayout(store).version === 2) {
          const target = `${resourceFolder(store, patch.resource_type ?? existing.resource_type)}/${existing.source.split("/").at(-1)}`;
          if (target !== existing.source) {
            if (stage.exists(target)) fail("That resource file already exists.");
            const raw = changed.get(existing.source);
            const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
            const yaml = parseDocument(match[1]);
            const sources = yaml.toJS().sources;
            if (Array.isArray(sources)) yaml.set("sources", sources.map(s => typeof s === "string" && /^(\.\.?\/)/.test(s) ? rebaseLink(s, existing.source, target) : s));
            write(target, `---\n${yaml.toString()}---\n${rebaseMarkdownLinks(match[2], existing.source, target)}`);
            stage.remove(existing.source);
            changed.set(existing.source, null);
          }
        }
      }
      else {
        const base = ["tool", "person", "agent"].includes(request.kind)
          ? ""
          : "business-map/";
        if (request.kind === "source" && request.id !== `source.${patch.object}`)
          fail("Source IDs are source.<object ID>.");
        const source = request.kind === "source"
          ? `intelligence/sources/${patch.object}.md`
          : workspacePath(store,
          request.kind === "process"
            ? `processes/${request.id}/process.md`
            : request.kind === "tool"
              ? `${resourceFolder(store, patch.resource_type)}/${request.id}.md`
              : `${base}${folders[request.kind]}/${request.id}.md`);
        const { body = "", ...fields } = patch;
        const data = {
          schema_version: 1,
          id: request.id,
          kind: request.kind,
          ...(request.kind === "process"
            ? {
                definition_stage: "discovery",
                object: null,
                state_property: null,
                related_objects: [],
                people: [],
                tools: [],
                entry: null,
                steps: [],
                transitions: [],
                sipoc: {
                  suppliers: [],
                  inputs: [],
                  outputs: [],
                  customers: [],
                },
                trigger: { kind: "manual", description: "" },
              }
            : {}),
          ...fields,
          ...(request.kind === "agent" ? { role: "specialist", origin: request.origin === "system" ? "system" : "user", group: fields.group ?? null, processes: fields.processes ?? [], tools: fields.tools ?? [] } : {}),
          status: request.kind === "agent" && request.origin !== "system" ? fields.status ?? "draft" : "draft",
          owner: ["agent", "process"].includes(request.kind) ? fields.owner ?? null : null,
          updated: new Date().toISOString().slice(0, 10),
          sources: [],
        };
        if (stage.exists(source))
          fail("That file already exists.");
        write(source, `---\n${stringify(data)}---\n\n${body.trim()}\n`);
        if (request.kind === "object") {
          const path = statePath("views/business-map.json");
          const saved = readableStatePath(stage, "views/business-map.json");
          const view = stage.isFile(saved)
            ? JSON.parse(stage.read(saved))
            : { groups: {}, objects: {} };
          const n = current.objects.filter(
            (o) => o.group === patch.group,
          ).length;
          view.objects[request.id] = {
            x: 24 + (n % 2) * 272,
            y: 80 + Math.floor(n / 2) * 172,
          };
          write(path, JSON.stringify(view, null, 2) + "\n");
        }
      }
      if (request.kind === "tool" && request.processes !== undefined) {
        const ids = request.processes;
        if (!Array.isArray(ids) || new Set(ids).size !== ids.length)
          fail("Processes must be a list of unique process IDs.");
        const processDocs = current.documents.filter(
          (d) => d.kind === "process",
        );
        if (!ids.every((id) => processDocs.some((d) => d.id === id)))
          fail("Choose existing processes.");
        for (const doc of processDocs) {
          const old = doc.tools ?? [];
          const has = old.includes(request.id),
            selected = ids.includes(doc.id);
          if (has !== selected)
            updateDoc(doc, {
              tools: selected
                ? [...old, request.id]
                : old.filter((id) => id !== request.id),
            });
        }
      }
      if (request.kind === "property" && request.attach) {
        bind(
          request.attach.object,
          {
            id: fieldIdentifier(request.attach.id),
            ref: request.id,
            required: !!request.attach.required,
            primary_key: false,
          },
          "create",
        );
      }
    }
    // A process save can also write its prompt files: what a decision's AI
    // follows (decisions/<process>/…) and what a step does, in the
    // describer's words (instructions/<process>/…). They're checked with the
    // process that points at them.
    if (request.files !== undefined) {
      if (request.kind !== "process") fail("Only a process saves prompt files.");
      if (!Array.isArray(request.files)) fail("Files must be a list.");
      for (const f of request.files) {
        const match =
          typeof f?.path === "string" &&
          f.path.match(/^(decisions|instructions)\/([a-z][a-z0-9.-]*)\/[a-z0-9][a-z0-9-]*\.md$/);
        if (!match || match[2] !== request.id)
          fail(`A prompt file must be decisions/${request.id}/… or instructions/${request.id}/… (${f?.path}).`);
        if (typeof f.text !== "string") fail("A prompt file's text must be text.");
        write(f.path, f.text.endsWith("\n") ? f.text : `${f.text}\n`);
      }
    }
    const candidate = readWorkspace(stage);
    if (readWorkspace(store).revision !== request.revision)
      fail(
        "The files changed during validation. Reopen the latest definition before saving.",
        409,
      );
    stage.commit();
    onWrite?.(changed);
    return {
      id: savedId,
      revision: candidate.revision,
      files: [...changed.keys()],
    };
  }
}
