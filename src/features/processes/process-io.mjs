// A Workmap's inputs and outputs, read from its map rather than typed in:
// what it starts with (the object the map moves, in its first state) and who
// or what starts it, what it ends with (the object in its end states), and
// the other Workmaps it comes from and goes to.

const containersOf = (process) => process?.lifecycle?.containers ?? [];

function whoStarts(event) {
  if (event.kind === "manual")
    return (event.who ?? [])
      .map((who) =>
        who.person
          ? { kind: "person", id: who.person }
          : who.group
            ? { kind: "department", id: who.group }
            : who.object
              ? { kind: "object", id: who.object }
              : who.name
                ? { kind: "name", label: who.name }
                : null,
      )
      .filter(Boolean);
  if (event.kind === "object-change") return [{ kind: "object", id: event.object }];
  if (event.kind === "external" && event.source)
    return [{ kind: "name", label: event.source }];
  if (event.kind === "schedule") return [{ kind: "name", label: "A schedule" }];
  return [];
}

export function processIO(process, processes) {
  const root = containersOf(process).find((c) => !c.parent);
  if (!root) return null;
  const states = root.states ?? [];
  const from = [];
  const comesFrom = [];
  const goesTo = [];
  for (const start of root.starts ?? []) {
    from.push(...whoStarts(start.event));
    if (start.event.kind === "process") comesFrom.push(start.event.process);
  }
  for (const other of processes) {
    if (other.id === process.id) continue;
    // Another Workmap that starts when this one finishes or hands over.
    if (
      containersOf(other).some((c) =>
        (c.starts ?? []).some(
          (s) => s.event.kind === "process" && s.event.process === process.id,
        ),
      )
    )
      goesTo.push(other.id);
  }
  // Hand-offs drawn between Workmaps on any map.
  for (const owner of processes)
    for (const c of containersOf(owner)) {
      const refs = c.references ?? [];
      const target = (id) => refs.find((r) => r.id === id)?.process;
      for (const handoff of c.handoffs ?? []) {
        const a = target(handoff.from);
        const b = target(handoff.to);
        if (a === process.id && b && b !== process.id) goesTo.push(b);
        if (b === process.id && a && a !== process.id) comesFrom.push(a);
      }
    }
  const known = (id) => processes.some((p) => p.id === id);
  const unique = (ids) => [...new Set(ids)].filter(known);
  const seen = new Set();
  return {
    object: root.object ?? null,
    start: states.find((s) => s.initial)?.label ?? null,
    ends: states.filter((s) => s.terminal).map((s) => s.label),
    from: from.filter((who) => {
      const key = `${who.kind}:${who.id ?? who.label}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
    comesFrom: unique(comesFrom),
    goesTo: unique(goesTo),
  };
}
