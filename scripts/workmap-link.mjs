// What a Workmap link shows (ADR 0002): one Workmap and only what it
// references. The map is cut down here, before it leaves the workspace, so
// a link can never reveal the rest of it.
//
// Included:
// - the shared Workmap, the Workmaps in its folder (its own processes), and
//   any Workmap those reference;
// - every object, property, link, action, area, tool, person and agent whose
//   ID they mention;
// - those records' documents, and the shared Workmaps' step files.
// Left out: other Workmaps, Intelligence sources, the overview, and the
// workspace's own name and files.

const folderOf = (source) =>
  /(^|\/)process\.md$/.test(source ?? "") ? source.replace(/\/?process\.md$/, "") : null;

// Every string anywhere in a value: the IDs a record mentions.
function strings(value, out = new Set()) {
  if (typeof value === "string") out.add(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) strings(v, out);
  return out;
}

/** The part of a compiled map (`brain`) a link to Workmap `id` may show. */
export function linkSnapshot(brain, id, { title } = {}) {
  const root = brain.processes.find((p) => p.id === id);
  if (!root) throw Object.assign(new Error(`No Workmap called ${id}.`), { status: 404 });
  const folder = folderOf(root.source);
  const included = new Set([id]);
  if (folder)
    for (const p of brain.processes) if (p.source?.startsWith(`${folder}/`)) included.add(p.id);
  // Workmaps the included ones reference, until nothing new turns up.
  for (let grew = true; grew; ) {
    grew = false;
    const mentioned = strings(brain.processes.filter((p) => included.has(p.id)));
    for (const p of brain.processes)
      if (!included.has(p.id) && mentioned.has(p.id)) {
        included.add(p.id);
        grew = true;
      }
  }
  const processes = brain.processes.filter((p) => included.has(p.id));
  const mentioned = strings(processes);
  const objects = (brain.objects ?? []).filter((o) => mentioned.has(o.id));
  const objectIds = new Set(objects.map((o) => o.id));
  for (const o of objects) strings(o, mentioned);
  const keep = (list = []) => list.filter((item) => mentioned.has(item.id));
  const relationships = (brain.relationships ?? []).filter((r) => objectIds.has(r.from) && objectIds.has(r.to));
  const properties = (brain.properties ?? []).filter(
    (p) => mentioned.has(p.id) || (p.usedBy ?? []).some((u) => objectIds.has(typeof u === "string" ? u : u?.object)),
  );
  const kept = new Set([
    ...processes,
    ...objects,
    ...relationships,
    ...properties,
    ...keep(brain.actions),
    ...keep(brain.groups),
    ...keep(brain.tools),
    ...keep(brain.people),
    ...keep(brain.agents),
  ].map((x) => x.id));
  return {
    ...brain,
    overview: null,
    presentation: { ...(brain.presentation ?? {}), notice: "" },
    index: (brain.index ?? []).filter((d) => kept.has(d.id)),
    documents: (brain.documents ?? []).filter((d) => kept.has(d.id)),
    groups: keep(brain.groups),
    objects,
    relationships,
    actions: keep(brain.actions),
    processes,
    tools: keep(brain.tools),
    people: keep(brain.people),
    agents: keep(brain.agents),
    properties,
    intelligence: { sources: [] },
    stepFiles: Object.fromEntries(Object.entries(brain.stepFiles ?? {}).filter(([pid]) => included.has(pid))),
    agent: { company: "link", name: title ?? root.title, entrypoint: null, contextRevision: brain.revision, revision: brain.revision, work: [] },
    link: { workmap: id, title: title ?? root.title },
  };
}
