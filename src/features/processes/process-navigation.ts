import brain from "../../lib/brain";
export function processTrail() {
  const query = window.location.hash.split("?")[1] ?? "";
  return [...new Set((new URLSearchParams(query).get("via") ?? "").split(","))]
    .filter((id) => brain.processes.some((p) => p.id === id))
    .slice(0, 20);
}
export function processHref(id: string, trail: string[] = []) {
  return `#/processes/${id}${trail.length ? `?via=${encodeURIComponent(trail.join(","))}` : ""}`;
}
export function referenceWouldCycle(
  target: string,
  owner: string,
  visited = new Set<string>(),
): boolean {
  if (target === owner) return true;
  if (visited.has(target)) return false;
  visited.add(target);
  return (
    brain.processes.find((p) => p.id === target)?.lifecycle?.containers ?? []
  ).some((c) =>
    (c.references ?? []).some((r) =>
      referenceWouldCycle(r.process, owner, visited),
    ),
  );
}
// Where a map is open: the sub-process it shows (`in`) and the step chosen on
// it (`step`). Both live in the link, so the sidebar tree can open either.
export function mapParams() {
  const query = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
  return { inside: query.get("in"), step: query.get("step") };
}
// The map moved into (or out of) a sub-process on its own: update the link
// without opening a new page, and tell the sidebar tree.
export function showInside(inside: string | null) {
  const [path, query = ""] = window.location.hash.split("?");
  const params = new URLSearchParams(query);
  if ((params.get("in") ?? null) === inside) return;
  if (inside) params.set("in", inside);
  else params.delete("in");
  params.delete("step");
  const next = params.toString();
  window.history.replaceState(
    window.history.state,
    "",
    next ? `${path}?${next}` : path,
  );
  window.dispatchEvent(new Event("workmap:focus"));
}
