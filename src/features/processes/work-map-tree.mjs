// The Work Maps tree: every work map, with the sub-processes (and steps)
// inside it. The sidebar panel and the Work Maps page both draw from it,
// so a map's contents read the same in both places.
//
// A map's nested items come from its canvas (its lifecycle): the containers
// drawn inside another container are sub-processes, and each container's
// transitions are its steps. A map without a canvas lists its defined steps.

const byPosition = (a, b) => {
  if (!a.position || !b.position) return 0;
  return a.position.x - b.position.x || a.position.y - b.position.y;
};

/** The link to a work map, optionally into one of its sub-processes and onto
 * one of its steps. */
export function mapHref(processId, inside, step) {
  const query = new URLSearchParams();
  if (inside) query.set("in", inside);
  if (step) query.set("step", step);
  const text = query.toString();
  return `#/processes/${processId}${text ? `?${text}` : ""}`;
}

function containerChildren(process, containers, container, isRoot) {
  const inside = isRoot ? null : container.id;
  const steps = (container.transitions ?? [])
    .filter((t) => (t.title ?? "").trim())
    .map((t) => ({
      key: `${process.id}/${container.id}/${t.id}`,
      kind: "step",
      title: t.title,
      href: mapHref(process.id, inside, t.id),
      position: t.position,
      children: [],
    }));
  const subs = containers
    .filter((c) => c.parent === container.id)
    .map((c) => ({
      key: `${process.id}/${c.id}`,
      kind: "sub",
      title: c.title,
      href: mapHref(process.id, c.id),
      position: c.position,
      children: containerChildren(process, containers, c, false),
    }));
  return [...steps, ...subs].sort(byPosition);
}

/** One work map and everything inside it. */
export function mapNode(process) {
  const containers = process.lifecycle?.containers ?? [];
  const root = containers.find((c) => !c.parent);
  const children = root
    ? containerChildren(process, containers, root, true)
    : (process.steps ?? []).map((s) => ({
        key: `${process.id}/${s.id}`,
        kind: "step",
        title: s.title,
        href: mapHref(process.id, null, s.id),
        children: [],
      }));
  return {
    key: process.id,
    kind: "map",
    title: process.title,
    href: mapHref(process.id),
    children,
  };
}

/** Every work map, A to Z. */
export function workMapTree(processes, titleOf = (p) => p.title) {
  return [...processes]
    .sort((a, b) => titleOf(a).localeCompare(titleOf(b)))
    .map(mapNode);
}

/** How many steps sit directly in a node, and how many sub-processes. */
export function countChildren(node) {
  return {
    steps: node.children.filter((c) => c.kind === "step").length,
    subs: node.children.filter((c) => c.kind === "sub").length,
  };
}

/** "6 steps · 2 subs" */
export function countLabel(node) {
  const { steps, subs } = countChildren(node);
  const parts = [`${steps} ${steps === 1 ? "step" : "steps"}`];
  if (subs) parts.push(`${subs} ${subs === 1 ? "sub" : "subs"}`);
  return parts.join(" · ");
}

/** The keys of the nodes on the way to the node the link points at, so the
 * tree can open them. The last key is the current node. */
export function pathTo(tree, hash) {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  const id = path.match(/^\/processes\/([^/]+)/)?.[1];
  if (!id) return [];
  const map = tree.find((node) => node.key === id);
  if (!map) return [];
  const params = new URLSearchParams(query);
  const target = mapHref(id, params.get("in"), params.get("step"));
  const found = [];
  const walk = (node, trail) => {
    if (node.href === target) {
      found.push(...trail, node.key);
      return true;
    }
    return node.children.some((child) => walk(child, [...trail, node.key]));
  };
  if (!walk(map, [])) {
    // Inside a sub-process with no step chosen, or a step that's gone:
    // fall back to the sub-process, then the map.
    const inside = mapHref(id, params.get("in"));
    const fallback = (node, trail) => {
      if (node.href === inside) {
        found.push(...trail, node.key);
        return true;
      }
      return node.children.some((c) => fallback(c, [...trail, node.key]));
    };
    if (!fallback(map, [])) found.push(map.key);
  }
  return found;
}
