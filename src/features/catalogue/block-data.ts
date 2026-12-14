// What the Building blocks pages show about an object and its properties:
// where its records live, which properties link to other objects, and how
// each property's type reads in plain words (Paper "Building blocks · Areas ›
// Objects › Properties").
import brain from "../../lib/brain.ts";
import { toolName } from "../intelligence/sources-model";
import { objects, type MapObject, type MapProperty } from "../objects/map-model";

export type Records = { tool: string; name: string; reads: string };

const toolTitles = () =>
  Object.fromEntries(brain.tools.map((t) => [t.id, t.title]));

/** The tool that holds an object's records (its primary source). */
export function recordsOf(objectId: string): Records | null {
  const primary = brain.intelligence?.sources.find(
    (s) => s.object === objectId,
  )?.primary;
  if (!primary) return null;
  return {
    tool: primary.tool,
    name: toolName(primary.tool, toolTitles()),
    reads: primary.reads,
  };
}

/** Every tool a person can choose for "Records live in". */
export function toolChoices() {
  const titles = toolTitles();
  const ids = new Set(
    brain.tools
      .filter((t) => (t.resourceType ?? "tool") === "tool")
      .map((t) => t.id),
  );
  for (const s of brain.intelligence?.sources ?? [])
    for (const e of [s.primary, ...s.also]) if (e) ids.add(e.tool);
  return [...ids]
    .map((id) => ({ id, name: toolName(id, titles) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The object a property points at, when it backs a link. */
export function linkTarget(objectId: string, propertyId: string) {
  const link = brain.relationships.find(
    (r) => r.backing?.object === objectId && r.backing?.property === propertyId,
  );
  return link ? objects.find((o) => o.id === link.backing.target_object) : undefined;
}

/** How many processes work on an object or use it. */
export function processesUsing(objectId: string) {
  return brain.processes.filter(
    (p) =>
      p.object === objectId ||
      (Array.isArray(p.related_objects) &&
        (p.related_objects as string[]).includes(objectId)),
  ).length;
}

const typeNames: Record<string, string> = {
  text: "Text",
  number: "Number",
  integer: "Whole number",
  decimal: "Decimal",
  boolean: "Yes / no",
  date: "Date",
  datetime: "Date and time",
  enum: "One of a list",
};
export const propertyTypes = Object.entries(typeNames).map(([value, label]) => ({
  value,
  label,
}));

/** A type in plain words: "Text", "One of 5", "→ Customer". */
export function typeLabel(
  property: Pick<MapProperty, "type" | "options">,
  target?: MapObject,
) {
  if (target) return `→ ${target.name}`;
  if (property.type === "enum") return `One of ${property.options.length}`;
  return typeNames[property.type] ?? property.type;
}

/** The identifying property first, then the rest in file order. */
export const keyFirst = <T extends { primaryKey: boolean }>(list: T[]) => [
  ...list.filter((p) => p.primaryKey),
  ...list.filter((p) => !p.primaryKey),
];

/** A field ID from a name: "Delivery date" → "delivery_date". */
export const fieldId = (name: string) =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^(?=[^a-z])/, "f_")
    .slice(0, 100);

/** An object file ID from a name: "Order line" → "order-line". */
export const objectId = (name: string) =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^(?=[^a-z])/, "o-");

/** An area's one-line summary, from its document. */
export const areaSummary = (id: string) =>
  (brain.documents as { id: string; kind: string; summary?: string }[]).find(
    (d) => d.kind === "group" && d.id === id,
  )?.summary ?? "";
