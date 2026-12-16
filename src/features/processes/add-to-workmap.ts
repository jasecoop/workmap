// Adding a person, area, tool, skill, agent or object from a menu on the map
// (Paper: "Workmap · map nodes" ⑩, and the step card's Add row, Pb12 ⑧). It
// writes one new file to the Workmap folder and reloads the folder's
// snapshot, so the new thing can be picked straight away.
import brain, { companyId, refreshCompanySnapshot } from "@/lib/brain";

export type AddKind = "person" | "area" | "tool" | "skill" | "agent" | "object" | "state";

export const ADD_LABEL: Record<AddKind, string> = {
  person: "Person",
  area: "Area",
  tool: "Tool",
  skill: "Skill",
  agent: "Agent",
  object: "Object",
  state: "State",
};

/** "as a person", "as an area". */
export const asA = (kind: AddKind) =>
  `as ${/^[aeiou]/i.test(ADD_LABEL[kind]) ? "an" : "a"} ${ADD_LABEL[kind].toLowerCase()}`;

/** Which kinds need an area: the folder files them under one. */
export const needsArea = (kind: AddKind) => kind === "person" || kind === "object";

export const slugOf = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

const taken = () =>
  new Set([
    ...brain.people.map((x) => x.id),
    ...brain.groups.map((x) => x.id),
    ...brain.tools.map((x) => x.id),
    ...brain.objects.map((x) => x.id),
    ...brain.agents.map((x) => x.id),
    ...brain.processes.map((x) => x.id),
  ]);

/** A free ID for a new file: the name as a slug, numbered when it's taken. */
export function idFor(kind: AddKind, name: string) {
  let base = slugOf(name) || kind;
  if (!/^[a-z]/.test(base)) base = `${kind}-${base}`;
  if (kind === "agent") base = `agent.${base}`;
  const used = taken();
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** Where the new file goes, to show under the form. */
export function fileFor(kind: AddKind, name: string) {
  const id = idFor(kind, name);
  const folder =
    kind === "person"
      ? "people"
      : kind === "area"
        ? "departments"
        : kind === "object"
          ? "objects"
          : kind === "agent"
            ? "agents"
            : kind === "skill"
              ? "skills"
              : "tools";
  return `${folder}/${id}.md`;
}

// New areas take the next colour along, with its tint.
const AREA_COLOURS: [string, string][] = [
  ["#2563eb", "#eef3fd"],
  ["#16a34a", "#ecf8f0"],
  ["#d97706", "#fdf5e9"],
  ["#7c3aed", "#f3eefd"],
  ["#db2777", "#fdeef5"],
  ["#0891b2", "#e9f7fa"],
  ["#65a30d", "#f1f8e8"],
  ["#dc2626", "#fdeeee"],
];

/** The area a new person or object most likely belongs to. */
export function defaultArea(hint?: string | null) {
  if (hint && brain.groups.some((g) => g.id === hint)) return hint;
  const person = brain.people.find((p) => p.id === hint);
  if (person) return person.group;
  return brain.groups[0]?.id ?? "";
}

async function post(body: Record<string, unknown>) {
  const response = await fetch("/api/brain/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ company: companyId, revision: brain.revision, ...body }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "Couldn't add it to the folder.");
  return result as { id: string; revision: string };
}

export type AddFields = { name: string; role?: string; area?: string };

/** Writes the new file and reloads the folder. Returns the new ID and the
 * folder's revision before and after, so an open map can carry on. */
export async function addToWorkmap(kind: Exclude<AddKind, "state">, fields: AddFields) {
  const name = fields.name.trim();
  if (!name) throw new Error("Give it a name.");
  if (needsArea(kind) && !fields.area) throw new Error("Choose an area first.");
  const before = brain.revision;
  const id = idFor(kind, name);
  // Every file needs a summary: a role, or a note to fill it in later.
  const summary = fields.role?.trim() || "Added from the map.";
  const common = { title: name, summary, body: "" };
  const request =
    kind === "person"
      ? { kind: "person", fields: { ...common, group: fields.area, role: fields.role?.trim() ?? "" } }
      : kind === "area"
        ? (() => {
            const [color, tint] = AREA_COLOURS[brain.groups.length % AREA_COLOURS.length];
            return { kind: "group", fields: { ...common, color, tint } };
          })()
        : kind === "object"
          ? { kind: "object", fields: { ...common, group: fields.area, properties: [] } }
          : kind === "agent"
            ? { kind: "agent", fields: { ...common, group: fields.area || null, owner: null } }
            : { kind: "tool", fields: { ...common, url: "", resource_type: kind } };
  await post({ ...request, mode: "create", id });
  await refreshCompanySnapshot();
  return { id, before, after: brain.revision };
}

/** Adds a status the map's object can be in. When the object's status is a
 * fixed list, the new name goes on that list in the object's file. */
export async function addStatusOption(objectId: string | null, propertyId: string | null, name: string) {
  const object = brain.objects.find((o) => o.id === objectId);
  const property = object?.properties.find((p) => p.id === propertyId);
  if (!object || !property || property.type !== "enum") return null;
  const before = brain.revision;
  const options: string[] = [...((property.options ?? []) as string[]), name];
  const toolField = (property as { toolField?: string }).toolField;
  if (property.shared)
    await post({ kind: "property", mode: "edit", id: property.definitionId, fields: { options } });
  else
    await post({
      kind: "local-property",
      mode: "edit",
      object: object.id,
      id: property.id,
      fields: {
        title: property.name,
        type: property.type,
        description: property.description ?? "",
        required: property.required,
        primary_key: property.primaryKey ?? false,
        options,
        ...(property.unit ? { unit: property.unit } : {}),
        ...(toolField !== undefined ? { tool_field: toolField } : {}),
      },
    });
  await refreshCompanySnapshot();
  return { before, after: brain.revision };
}

/** How many steps across the Workmap use something, for the pickers. */
export function stepCount(kind: AddKind, id: string) {
  let n = 0;
  for (const p of brain.processes)
    for (const c of p.lifecycle?.containers ?? [])
      for (const t of c.transitions ?? []) {
        const uses =
          kind === "tool" || kind === "skill"
            ? (t.tools ?? []).includes(id) || t.ai === id
            : kind === "object"
              ? (t.inputs ?? []).includes(id) || (t.outputs ?? []).some((o) => o.object === id) || c.object === id
              : kind === "agent"
                ? t.agent === id
                : t.by === id || t.owner === id;
        if (uses) n++;
      }
  return n;
}
