// "Check your records": the records the business keeps and the properties
// on each, read by Claude Code from the connected tools. The person moves a
// property to the record it belongs to, removes it or renames it.
import type { FlowStep, Insights } from "./flow-model.ts";

export type RecordProperty = {
  id: string;
  name: string;
  // Text, Date, Money, Link…
  type: string;
  // The tool it was read from, e.g. "Square".
  source: string;
};
export type CheckedRecord = {
  name: string;
  sources: string[];
  // The big steps it comes up in.
  steps: string[];
  properties: RecordProperty[];
};
export type RecordProperties = {
  records: CheckedRecord[];
  // Properties Claude Code couldn't place on a record.
  unplaced: RecordProperty[];
};

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();
const clean = (value: string, max: number) =>
  value.trim().replace(/\s+/g, " ").slice(0, max);

/**
 * The records named so far, without properties: the revenue records and
 * every record Claude Code found while the steps were described, each with
 * the steps it came up in.
 */
export function namedRecords(
  records: { name: string }[],
  flow: FlowStep[],
  insights: Insights,
): RecordProperties {
  const out: CheckedRecord[] = [];
  const add = (name: string, step?: string) => {
    const n = clean(name, 60);
    if (!n) return;
    let record = out.find((r) => same(r.name, n));
    if (!record) {
      if (out.length >= 12) return;
      record = { name: n, sources: [], steps: [], properties: [] };
      out.push(record);
    }
    if (step && !record.steps.includes(step)) record.steps.push(step);
  };
  for (const r of records) add(r.name);
  for (const step of flow)
    for (const name of insights[step.id]?.found?.records ?? [])
      add(name, step.title);
  return { records: out, unplaced: [] };
}

export const propertyCount = (map: RecordProperties) =>
  map.records.reduce((n, r) => n + r.properties.length, 0) +
  map.unplaced.length;

/** The tools the properties were read from, in order of first use. */
export function propertySources(map: RecordProperties) {
  const all = [...map.records.flatMap((r) => r.properties), ...map.unplaced];
  return [...new Set(all.map((p) => p.source.trim()).filter(Boolean))];
}

function findProperty(map: RecordProperties, id: string) {
  return (
    map.unplaced.find((p) => p.id === id) ??
    map.records.flatMap((r) => r.properties).find((p) => p.id === id)
  );
}
function without(map: RecordProperties, id: string): RecordProperties {
  return {
    records: map.records.map((r) =>
      r.properties.some((p) => p.id === id)
        ? { ...r, properties: r.properties.filter((p) => p.id !== id) }
        : r,
    ),
    unplaced: map.unplaced.filter((p) => p.id !== id),
  };
}

/**
 * Move a property onto a record (by name), before another property when
 * `before` is given, or back to the unplaced tray when `to` is null.
 */
export function moveProperty(
  map: RecordProperties,
  id: string,
  to: string | null,
  before?: string,
): RecordProperties {
  const property = findProperty(map, id);
  if (!property || before === id) return map;
  const rest = without(map, id);
  const insert = (list: RecordProperty[]) => {
    const at = before ? list.findIndex((p) => p.id === before) : -1;
    return at < 0
      ? [...list, property]
      : [...list.slice(0, at), property, ...list.slice(at)];
  };
  if (to === null) return { ...rest, unplaced: insert(rest.unplaced) };
  if (!rest.records.some((r) => r.name === to)) return map;
  return {
    ...rest,
    records: rest.records.map((r) =>
      r.name === to ? { ...r, properties: insert(r.properties) } : r,
    ),
  };
}

export const removeProperty = (map: RecordProperties, id: string) =>
  without(map, id);

export function renameProperty(
  map: RecordProperties,
  id: string,
  name: string,
): RecordProperties {
  const n = clean(name, 60);
  if (!n) return map;
  const rename = (list: RecordProperty[]) =>
    list.map((p) => (p.id === id ? { ...p, name: n } : p));
  return {
    records: map.records.map((r) => ({ ...r, properties: rename(r.properties) })),
    unplaced: rename(map.unplaced),
  };
}

function nextId(map: RecordProperties) {
  const all = [...map.records.flatMap((r) => r.properties), ...map.unplaced];
  const n = Math.max(
    0,
    ...all.map((p) => Number(/^p(\d+)$/.exec(p.id)?.[1]) || 0),
  );
  return `p${n + 1}`;
}

/** Add a property the person typed to a record; duplicates are ignored. */
export function addProperty(
  map: RecordProperties,
  record: string,
  name: string,
): RecordProperties {
  const n = clean(name, 60);
  const target = map.records.find((r) => r.name === record);
  if (!n || !target || target.properties.length >= 30) return map;
  if (target.properties.some((p) => same(p.name, n))) return map;
  const property = { id: nextId(map), name: n, type: "", source: "" };
  return {
    ...map,
    records: map.records.map((r) =>
      r === target ? { ...r, properties: [...r.properties, property] } : r,
    ),
  };
}

/** Add a record the person typed; duplicates are ignored. */
export function addCheckedRecord(
  map: RecordProperties,
  name: string,
): RecordProperties {
  const n = clean(name, 60);
  if (!n || map.records.length >= 12 || map.records.some((r) => same(r.name, n)))
    return map;
  return {
    ...map,
    records: [...map.records, { name: n, sources: [], steps: [], properties: [] }],
  };
}

/** Remove a record; its properties go back to the tray. */
export function removeCheckedRecord(
  map: RecordProperties,
  name: string,
): RecordProperties {
  const record = map.records.find((r) => r.name === name);
  if (!record) return map;
  return {
    records: map.records.filter((r) => r !== record),
    unplaced: [...map.unplaced, ...record.properties].slice(0, 30),
  };
}

/** The records and their properties, for the Mapping brief. */
export function propertiesBrief(map: RecordProperties | undefined) {
  const records = (map?.records ?? []).filter((r) => r.properties.length);
  if (!records.length) return "";
  return `Records and their properties (checked by the person): ${records
    .map(
      (r) =>
        `${r.name}: ${r.properties
          .map((p) =>
            [p.name, p.type && p.type.toLowerCase(), p.source && `from ${p.source}`]
              .filter(Boolean)
              .join(", "),
          )
          .map((x) => `${x}`)
          .join("; ")}`,
    )
    .join(". ")}.`;
}
