// Centred modals for creating and editing an object or one of its properties
// (Paper "Building blocks · Areas › Objects › Properties", boards ④ and ⑤).
// Both save through /api/brain/save: an object with its whole property list,
// then where its records live as the object's Intelligence source.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Box, ChevronDown, GripVertical, KeyRound, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import snapshot, { companyId, scopedKey, snapshotUrl } from "@/lib/brain";
import { logoSlug, ToolLogo } from "@/lib/tool-logo";
import {
  emptySources,
  sourceFields,
  toolName,
  withPrimary,
  type ObjectSources,
} from "../intelligence/sources-model";
import { fieldId, objectId, propertyTypes } from "../catalogue/block-data";
import "./block-dialogs.css";

type ObjectConfig = { id?: string; group?: string };
type PropertyConfig = { object?: string; id?: string };

export function openObjectDialog(config: ObjectConfig = {}) {
  window.dispatchEvent(new CustomEvent("edit-object", { detail: config }));
}
export function openPropertyDialog(config: PropertyConfig = {}) {
  window.dispatchEvent(new CustomEvent("edit-property", { detail: config }));
}

/** A property as it is written in the object's Markdown file. */
type RawProperty = {
  id: string;
  title?: string;
  type?: string;
  required: boolean;
  primary_key?: boolean;
  options?: string[];
  ref?: string;
  description?: string;
  unit?: string;
  tool_field?: string;
  [key: string]: unknown;
};
type Doc = {
  id: string;
  kind: string;
  title: string;
  summary: string;
  group?: string;
  source: string;
  properties?: RawProperty[];
  data_type?: string;
  options?: string[];
};
type Snapshot = {
  revision: string;
  documents: Doc[];
  groups: { id: string; name: string; color: string }[];
  tools: { id: string; title: string; resourceType?: string }[];
  intelligence?: { sources: ObjectSources[] };
};

/** A property row being edited. `key` stays put while the ID changes. */
type Row = RawProperty & { key: string; isNew: boolean };

async function latestSnapshot(): Promise<Snapshot> {
  const response = await fetch(snapshotUrl());
  if (!response.ok)
    throw new Error("Editing is available when Workmap runs on your folder.");
  return (await response.json()) as Snapshot;
}

async function save(body: Record<string, unknown>) {
  const response = await fetch("/api/brain/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ company: companyId, ...body }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "Could not save.");
}

function finish(hash?: string) {
  sessionStorage.setItem(scopedKey("workmap.saved"), "Saved");
  if (hash) window.location.hash = hash;
  window.location.reload();
}

let rowKey = 0;
const toRow = (p: RawProperty, isNew = false): Row => ({
  ...p,
  key: `row-${rowKey++}`,
  isNew,
});

/** A shared property's name and type, from its own definition file. */
function shared(data: Snapshot, ref?: string) {
  return data.documents.find((d) => d.kind === "property" && d.id === ref);
}
const rowName = (data: Snapshot, row: RawProperty) =>
  row.ref ? (shared(data, row.ref)?.title ?? row.ref) : (row.title ?? "");
const rowType = (data: Snapshot, row: RawProperty) =>
  row.ref ? (shared(data, row.ref)?.data_type ?? "text") : (row.type ?? "text");

/** The rows as they go back into the object's file. */
function toFile(rows: Row[], data: Snapshot): RawProperty[] {
  const ids = new Set<string>();
  const keys = rows.filter((r) => r.primary_key).length;
  if (!rows.length) throw new Error("Add at least one property.");
  if (keys !== 1)
    throw new Error("Choose one property that identifies each record.");
  return rows.map((row) => {
    const name = rowName(data, row).trim();
    if (!name) throw new Error("Give every property a name.");
    const id = row.isNew ? row.id || fieldId(name) : row.id;
    if (!/^[a-z][a-z0-9_.-]*$/.test(id))
      throw new Error(`“${name}” needs a name that starts with a letter.`);
    if (ids.has(id)) throw new Error(`Two properties are called “${name}”.`);
    ids.add(id);
    const { key: _key, isNew: _isNew, ...rest } = row;
    void _key;
    void _isNew;
    const out: RawProperty = {
      ...rest,
      id,
      required: row.primary_key ? true : row.required,
    };
    // Only write primary_key where it says something.
    if (row.primary_key) out.primary_key = true;
    else if (rest.primary_key === false) out.primary_key = false;
    else delete out.primary_key;
    if (row.ref) return out;
    out.title = name;
    if (out.type === "enum") {
      out.options = (out.options ?? []).map((o) => o.trim()).filter(Boolean);
      if (!out.options.length)
        throw new Error(`Add the options for “${name}”.`);
    } else delete out.options;
    if (!out.tool_field) delete out.tool_field;
    return out;
  });
}

/** Saves where an object's records live, when that changed. */
async function saveRecords(
  object: string,
  name: string,
  tool: string,
  reads: string,
) {
  const data = await latestSnapshot();
  const current = data.intelligence?.sources.find((s) => s.object === object);
  const same =
    (current?.primary?.tool ?? "") === tool &&
    (current?.primary?.reads ?? "") === reads;
  if (same || (!current && !tool)) return;
  const next = withPrimary(
    current ?? emptySources(object),
    tool ? { tool, reads } : null,
  );
  await save({
    revision: data.revision,
    kind: "source",
    mode: current ? "edit" : "create",
    id: next.id,
    fields: sourceFields(next, name),
  });
}

function toolOptions(data: Snapshot) {
  const titles = Object.fromEntries(data.tools.map((t) => [t.id, t.title]));
  const ids = new Set(
    data.tools
      .filter((t) => (t.resourceType ?? "tool") === "tool")
      .map((t) => t.id),
  );
  for (const s of data.intelligence?.sources ?? [])
    for (const e of [s.primary, ...s.also]) if (e) ids.add(e.tool);
  return [...ids]
    .map((id) => ({ id, name: toolName(id, titles) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------- small parts ---------- */

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="bd-field">
      <span className="bd-label">{label}</span>
      {children}
      {hint && <small className="bd-hint">{hint}</small>}
    </label>
  );
}

function Select({
  value,
  onChange,
  children,
  lead,
  ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  lead?: ReactNode;
  "aria-label"?: string;
  disabled?: boolean;
}) {
  return (
    <span className="bd-select">
      {lead}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown aria-hidden="true" />
    </span>
  );
}

function ToolIcon({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <ToolLogo
      slug={logoSlug(name)}
      size={size}
      fallback={<span className="bd-tool-fallback">{name.charAt(0)}</span>}
    />
  );
}

function Rule({
  title,
  detail,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  detail: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="bd-rule">
      <span className="bd-rule-text">
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <Switch
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onChange(value)}
      />
    </label>
  );
}

function Shell({
  title,
  description,
  onClose,
  footer,
  children,
  onSubmit,
}: {
  title: string;
  description: ReactNode;
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
  onSubmit: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="block-dialog">
        <form
          className="bd-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <header className="bd-header">
            <div>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription render={<div />}>{description}</DialogDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close"
              onClick={onClose}
            >
              <X />
            </Button>
          </header>
          <div className="bd-body">{children}</div>
          <footer className="bd-footer">{footer}</footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ErrorNote({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (text) ref.current?.scrollIntoView({ block: "nearest" });
  }, [text]);
  return text ? (
    <div className="bd-error" role="alert" ref={ref}>
      {text}
    </div>
  ) : null;
}

/* ---------- New / edit object ---------- */

type ObjectDraft = {
  mode: "create" | "edit";
  id: string;
  name: string;
  summary: string;
  group: string;
  tool: string;
  reads: string;
  rows: Row[];
  source: string;
};

function objectDraft(data: Snapshot, id?: string, area?: string): ObjectDraft {
  const doc = data.documents.find((d) => d.kind === "object" && d.id === id);
  const primary = data.intelligence?.sources.find((s) => s.object === id)
    ?.primary;
  if (doc)
    return {
      mode: "edit",
      id: doc.id,
      name: doc.title,
      summary: doc.summary,
      group: doc.group ?? "",
      tool: primary?.tool ?? "",
      reads: primary?.reads ?? "",
      rows: (doc.properties ?? []).map((p) => toRow(p)),
      source: doc.source,
    };
  return {
    mode: "create",
    id: "",
    name: "",
    summary: "",
    group:
      data.groups.find((g) => g.id === area)?.id ?? data.groups[0]?.id ?? "",
    tool: "",
    reads: "",
    rows: [
      toRow(
        { id: "", title: "", type: "text", required: true, primary_key: true },
        true,
      ),
    ],
    source: "",
  };
}

function ObjectDialog({
  data,
  initial,
  onClose,
}: {
  data: Snapshot;
  initial: ObjectDraft;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const tools = toolOptions(data);
  const toolLabel = tools.find((t) => t.id === draft.tool)?.name ?? "";
  const group = data.groups.find((g) => g.id === draft.group);
  const id = draft.mode === "create" ? objectId(draft.name) : draft.id;
  const update = (patch: Partial<ObjectDraft>) =>
    setDraft((d) => ({ ...d, ...patch }));
  const updateRow = (key: string, patch: Partial<Row>) =>
    update({
      rows: draft.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    });
  const makeKey = (key: string) =>
    update({
      rows: draft.rows.map((r) => ({
        ...r,
        primary_key: r.key === key ? true : r.primary_key ? false : undefined,
        required: r.key === key ? true : r.required,
      })),
    });
  const add = () => {
    const row = toRow(
      { id: "", title: "", type: "text", required: false, primary_key: false },
      true,
    );
    update({ rows: [...draft.rows, row] });
    setOpen(row.key);
  };
  async function submit() {
    setError("");
    if (!draft.name.trim()) return setError("Give the object a name.");
    if (!id) return setError("Give the object a name that has letters in it.");
    if (!draft.group) return setError("Choose an area.");
    setSaving(true);
    try {
      const properties = toFile(draft.rows, data);
      await save({
        revision: data.revision,
        mode: draft.mode,
        kind: "object",
        id,
        fields: {
          title: draft.name.trim(),
          summary: draft.summary.trim() || draft.name.trim(),
          group: draft.group,
          properties,
          ...(draft.mode === "create" ? { body: "" } : {}),
        },
      });
      await saveRecords(id, draft.name.trim(), draft.tool, draft.reads.trim());
      finish(
        draft.mode === "create"
          ? `/business-map/objects/${id}/overview`
          : undefined,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }
  return (
    <Shell
      title={draft.mode === "create" ? "New object" : "Edit object"}
      description="Something your processes work on, like an order or a return."
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <span className="bd-path">
            {draft.mode === "edit"
              ? `Saves to ${draft.source}`
              : id
                ? `Saves as ${id}.md`
                : ""}
          </span>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving
              ? "Saving…"
              : draft.mode === "create"
                ? "Create object"
                : "Save"}
          </Button>
        </>
      }
    >
      <Field label="Name">
        <input
          autoFocus
          value={draft.name}
          placeholder="Return"
          onChange={(e) => update({ name: e.target.value })}
        />
      </Field>
      <Field label="Description">
        <input
          value={draft.summary}
          placeholder="Shoes sent back for a refund or swap"
          onChange={(e) => update({ summary: e.target.value })}
        />
      </Field>
      <div className="bd-pair">
        <Field label="Area">
          <Select
            value={draft.group}
            onChange={(group) => update({ group })}
            lead={
              <span
                className="bd-dot"
                style={{ background: group?.color ?? "#a3a3a3" }}
                aria-hidden="true"
              />
            }
          >
            {data.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Records live in">
          <Select
            value={draft.tool}
            onChange={(tool) => update({ tool })}
            lead={toolLabel ? <ToolIcon name={toolLabel} /> : undefined}
          >
            <option value="">Not in a tool yet</option>
            {tools.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {draft.tool && (
        <Field
          label={`Called in ${toolLabel}`}
          hint={`What ${toolLabel} calls these records, e.g. Tickets or Orders.`}
        >
          <input
            value={draft.reads}
            placeholder="Tickets"
            onChange={(e) => update({ reads: e.target.value })}
          />
        </Field>
      )}
      <div className="bd-field">
        <span className="bd-label">Properties</span>
        <div className="bd-list">
          {draft.rows.map((row) => {
            const type = rowType(data, row);
            const expanded = open === row.key;
            return (
              <div
                key={row.key}
                className="bd-prop"
                data-open={expanded || undefined}
              >
                <div className="bd-prop-row">
                  <span className="bd-slot" title={row.primary_key ? "Identifies each record" : undefined}>
                    {row.primary_key && <KeyRound aria-label="Identifies each record" />}
                  </span>
                  {row.ref ? (
                    <span className="bd-prop-name" data-key={row.primary_key || undefined}>
                      {rowName(data, row)}
                    </span>
                  ) : (
                    <input
                      className="bd-prop-name"
                      data-key={row.primary_key || undefined}
                      aria-label="Property name"
                      placeholder="Property name"
                      value={row.title ?? ""}
                      onChange={(e) => updateRow(row.key, { title: e.target.value })}
                    />
                  )}
                  {row.ref ? (
                    <span className="bd-pill" title="Shared definition">
                      {propertyTypes.find((t) => t.value === type)?.label ?? type}
                    </span>
                  ) : (
                    <span className="bd-pill">
                      <select
                        aria-label={`Type of ${row.title || "property"}`}
                        value={type}
                        onChange={(e) => updateRow(row.key, { type: e.target.value })}
                      >
                        {propertyTypes.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown aria-hidden="true" />
                    </span>
                  )}
                  <button
                    type="button"
                    className="bd-icon-button"
                    aria-expanded={expanded}
                    aria-label={`Rules for ${rowName(data, row) || "property"}`}
                    onClick={() => setOpen(expanded ? null : row.key)}
                  >
                    <ChevronDown data-open={expanded || undefined} />
                  </button>
                  <button
                    type="button"
                    className="bd-icon-button"
                    aria-label={`Remove ${rowName(data, row) || "property"}`}
                    onClick={() =>
                      update({ rows: draft.rows.filter((r) => r.key !== row.key) })
                    }
                  >
                    <X />
                  </button>
                </div>
                {expanded && (
                  <div className="bd-prop-rules">
                    {type === "enum" && !row.ref && (
                      <Field label="Options" hint="One per line.">
                        <textarea
                          rows={3}
                          value={(row.options ?? []).join("\n")}
                          onChange={(e) =>
                            updateRow(row.key, { options: e.target.value.split("\n") })
                          }
                        />
                      </Field>
                    )}
                    <div className="bd-rule-pair">
                      <Rule
                        title="Required"
                        detail="Every record has it"
                        checked={!!row.primary_key || row.required}
                        disabled={!!row.primary_key}
                        onChange={(required) => updateRow(row.key, { required })}
                      />
                      <Rule
                        title="Identifies it"
                        detail="Tells records apart"
                        checked={!!row.primary_key}
                        disabled={!!row.primary_key}
                        onChange={() => makeKey(row.key)}
                      />
                    </div>
                    {draft.tool && (
                      <Field label={`Field in ${toolLabel}`}>
                        <input
                          className="bd-mono"
                          placeholder="field_name"
                          value={row.tool_field ?? ""}
                          onChange={(e) =>
                            updateRow(row.key, { tool_field: e.target.value })
                          }
                        />
                      </Field>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          <button type="button" className="bd-add" onClick={add}>
            <span className="bd-slot">
              <Plus aria-hidden="true" />
            </span>
            Add property
          </button>
        </div>
        <small className="bd-hint">
          The key property identifies each record. Open a row to set its rules.
        </small>
      </div>
      <ErrorNote text={error} />
    </Shell>
  );
}

/* ---------- New / edit property ---------- */

type PropertyDraft = {
  mode: "create" | "edit";
  object: string;
  row: Row;
};

function propertyDraft(data: Snapshot, config: PropertyConfig): PropertyDraft {
  const objectDoc = data.documents.find(
    (d) => d.kind === "object" && d.id === config.object,
  );
  const existing = objectDoc?.properties?.find((p) => p.id === config.id);
  return existing
    ? { mode: "edit", object: objectDoc!.id, row: toRow(existing) }
    : {
        mode: "create",
        object:
          objectDoc?.id ??
          data.documents.find((d) => d.kind === "object")?.id ??
          "",
        row: toRow(
          { id: "", title: "", type: "text", required: false, primary_key: false },
          true,
        ),
      };
}

function PropertyDialog({
  data,
  initial,
  onClose,
}: {
  data: Snapshot;
  initial: PropertyDraft;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const objectsList = data.documents.filter((d) => d.kind === "object");
  const objectDoc = objectsList.find((d) => d.id === draft.object);
  const group = data.groups.find((g) => g.id === objectDoc?.group);
  const primary = data.intelligence?.sources.find(
    (s) => s.object === draft.object,
  )?.primary;
  const toolLabel = primary
    ? toolName(
        primary.tool,
        Object.fromEntries(data.tools.map((t) => [t.id, t.title])),
      )
    : "";
  const row = draft.row;
  const type = rowType(data, row);
  const name = rowName(data, row);
  const currentKey = objectDoc?.properties?.find((p) => p.primary_key);
  const setRow = (patch: Partial<Row>) =>
    setDraft((d) => ({ ...d, row: { ...d.row, ...patch } }));

  async function write(remove = false) {
    setError("");
    if (!objectDoc) return setError("Choose an object.");
    setSaving(true);
    try {
      const others = (objectDoc.properties ?? [])
        .filter((p) => p.id !== (draft.mode === "edit" ? initial.row.id : ""))
        .map((p) => toRow(p));
      const rows = remove
        ? others
        : row.primary_key
          ? [
              ...others.map((r) =>
                r.primary_key ? { ...r, primary_key: false } : r,
              ),
              row,
            ]
          : [...others, row];
      // Keep the property where it was in the file.
      if (!remove && draft.mode === "edit") {
        const at = (objectDoc.properties ?? []).findIndex(
          (p) => p.id === initial.row.id,
        );
        rows.splice(rows.length - 1, 1);
        rows.splice(at, 0, row);
      }
      await save({
        revision: data.revision,
        mode: "edit",
        kind: "object",
        id: objectDoc.id,
        fields: { properties: toFile(rows, data) },
      });
      finish();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  return (
    <Shell
      title={draft.mode === "create" ? "New property" : "Edit property"}
      description={
        objectDoc ? (
          <span className="bd-context">
            <Box style={{ color: group?.color }} aria-hidden="true" />
            {objectDoc.title}
            {group && ` · ${group.name}`}
          </span>
        ) : (
          "Something an object keeps, like a status or a date."
        )
      }
      onClose={onClose}
      onSubmit={() => write()}
      footer={
        <>
          {draft.mode === "edit" && !initial.row.primary_key ? (
            <button
              type="button"
              className="bd-delete"
              disabled={saving}
              onClick={() => {
                if (window.confirm(`Delete “${name}” from ${objectDoc?.title}?`))
                  void write(true);
              }}
            >
              Delete property
            </button>
          ) : (
            <span className="bd-path" />
          )}
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : draft.mode === "create" ? "Create property" : "Save"}
          </Button>
        </>
      }
    >
      {draft.mode === "create" && (
        <Field label="Object">
          <Select
            value={draft.object}
            onChange={(object) => setDraft((d) => ({ ...d, object }))}
            lead={<Box className="bd-lead-icon" style={{ color: group?.color }} aria-hidden="true" />}
          >
            {objectsList.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="bd-pair">
        <Field label="Name">
          {row.ref ? (
            <input value={name} readOnly />
          ) : (
            <input
              autoFocus
              value={row.title ?? ""}
              placeholder="Status"
              onChange={(e) => setRow({ title: e.target.value })}
            />
          )}
        </Field>
        <Field label="Type">
          <Select
            value={type}
            disabled={!!row.ref}
            onChange={(value) =>
              setRow({
                type: value,
                ...(value === "enum" && !row.options?.length
                  ? { options: [""] }
                  : {}),
              })
            }
          >
            {propertyTypes.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {row.ref && (
        <p className="bd-info">
          This property uses a shared definition, so its name and type are set
          on the shared property. You can still change its rules here.
        </p>
      )}
      {type === "enum" && !row.ref && (
        <div className="bd-field">
          <span className="bd-label">Options</span>
          <div className="bd-list">
            {(row.options ?? []).map((option, i) => (
              <div className="bd-option" key={i}>
                <GripVertical aria-hidden="true" />
                <input
                  aria-label={`Option ${i + 1}`}
                  value={option}
                  placeholder="Option"
                  onChange={(e) =>
                    setRow({
                      options: (row.options ?? []).map((o, j) =>
                        j === i ? e.target.value : o,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  className="bd-icon-button"
                  aria-label={`Remove ${option || "option"}`}
                  onClick={() =>
                    setRow({
                      options: (row.options ?? []).filter((_, j) => j !== i),
                    })
                  }
                >
                  <X />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="bd-add"
              onClick={() => setRow({ options: [...(row.options ?? []), ""] })}
            >
              <span className="bd-slot">
                <Plus aria-hidden="true" />
              </span>
              Add option
            </button>
          </div>
        </div>
      )}
      <div className="bd-field">
        <span className="bd-label">Rules</span>
        <div className="bd-list">
          <Rule
            title="Required"
            detail={`Every ${objectDoc?.title.toLowerCase() ?? "record"} must have ${name ? `a ${name.toLowerCase()}` : "it"}`}
            checked={!!row.primary_key || row.required}
            disabled={!!row.primary_key}
            onChange={(required) => setRow({ required })}
          />
          <Rule
            title="Identifies it"
            detail={
              row.primary_key
                ? `Tells each ${objectDoc?.title.toLowerCase() ?? "record"} apart`
                : currentKey
                  ? `${rowName(data, currentKey)} identifies each ${objectDoc?.title.toLowerCase() ?? "record"} now`
                  : "Tells records apart"
            }
            checked={!!row.primary_key}
            disabled={!!initial.row.primary_key}
            onChange={(primary_key) =>
              setRow({ primary_key, ...(primary_key ? { required: true } : {}) })
            }
          />
        </div>
      </div>
      <Field
        label={toolLabel ? `Field in ${toolLabel}` : "Field in the tool"}
        hint={
          toolLabel
            ? undefined
            : "Set where this object's records live to say which field this is."
        }
      >
        <span className="bd-select bd-input-lead">
          {toolLabel && <ToolIcon name={toolLabel} />}
          <input
            className="bd-mono"
            placeholder="field_name"
            value={row.tool_field ?? ""}
            onChange={(e) => setRow({ tool_field: e.target.value })}
          />
        </span>
      </Field>
      <ErrorNote text={error} />
    </Shell>
  );
}

/* ---------- host ---------- */

type Open =
  | { kind: "object"; data: Snapshot; draft: ObjectDraft }
  | { kind: "property"; data: Snapshot; draft: PropertyDraft };

/** Mount once: listens for openObjectDialog / openPropertyDialog. */
export function BlockDialogs() {
  const [open, setOpen] = useState<Open | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const load = async () => {
      try {
        return await latestSnapshot();
      } catch (e) {
        setNotice(e instanceof Error ? e.message : String(e));
        return snapshot as unknown as Snapshot;
      }
    };
    const onObject = async (event: Event) => {
      const data = await load();
      const config = (event as CustomEvent<ObjectConfig>).detail;
      setOpen({ kind: "object", data, draft: objectDraft(data, config.id, config.group) });
    };
    const onProperty = async (event: Event) => {
      const data = await load();
      const config = (event as CustomEvent<PropertyConfig>).detail;
      setOpen({ kind: "property", data, draft: propertyDraft(data, config) });
    };
    window.addEventListener("edit-object", onObject);
    window.addEventListener("edit-property", onProperty);
    return () => {
      window.removeEventListener("edit-object", onObject);
      window.removeEventListener("edit-property", onProperty);
    };
  }, []);
  const close = () => {
    setOpen(null);
    setNotice("");
  };
  if (!open) return null;
  return (
    <>
      {notice && (
        <div className="bd-notice" role="status">
          {notice}
        </div>
      )}
      {open.kind === "object" ? (
        <ObjectDialog data={open.data} initial={open.draft} onClose={close} />
      ) : (
        <PropertyDialog data={open.data} initial={open.draft} onClose={close} />
      )}
    </>
  );
}
