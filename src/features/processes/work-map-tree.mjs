// The Workmaps tree: every work map, with the sub-processes (and steps)
// inside it. The sidebar panel and the Workmaps page both draw from it,
// so a map's contents read the same in both places.
//
// A map's nested items come from its canvas (its lifecycle): the containers
// drawn inside another container are sub-processes, and each container's
// transitions are its steps. A map without a canvas lists its defined steps.
//
// The tree is the folders on disk: a Workmap whose folder sits inside
// another Workmap's folder is listed under it, and under one of its
// sub-processes when the folder in between is named after that
// sub-process (processes/a/sub/b/process.md). Workmaps point at each other
// by ID, so where a folder sits never changes what a map shows.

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
      processId: process.id,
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
      processId: process.id,
      containerId: c.id,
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
        processId: process.id,
        kind: "step",
        title: s.title,
        href: mapHref(process.id, null, s.id),
        children: [],
      }));
  return {
    key: process.id,
    processId: process.id,
    kind: "map",
    title: process.title,
    href: mapHref(process.id),
    children,
  };
}

const folderOf = (source) =>
  typeof source === "string" && /(^|\/)process\.md$/.test(source.replaceAll("\\", "/"))
    ? source.replaceAll("\\", "/").replace(/\/?process\.md$/, "")
    : null;

/** Where a Workmap sits in the tree, from its folder: under the nearest
 * Workmap whose folder holds it, and under that Workmap's sub-process when
 * the one folder in between is named after it. Null at the top. */
export function homeOf(process, processes) {
  const dir = folderOf(process.source);
  if (!dir) return null;
  const byFolder = new Map(
    processes.flatMap((p) => {
      const d = folderOf(p.source);
      return d ? [[d, p]] : [];
    }),
  );
  const parts = dir.split("/");
  for (let i = parts.length - 1; i > 0; i--) {
    const parent = byFolder.get(parts.slice(0, i).join("/"));
    if (!parent || parent.id === process.id) continue;
    const between = parts.slice(i, -1);
    const sub =
      between.length === 1
        ? (parent.lifecycle?.containers ?? []).find(
            (c) => c.parent && c.id === between[0],
          )
        : undefined;
    return { process: parent.id, container: sub?.id ?? null };
  }
  return null;
}

const findNode = (nodes, key) => {
  for (const node of nodes) {
    if (node.key === key) return node;
    const found = findNode(node.children, key);
    if (found) return found;
  }
  return undefined;
};

/** Every work map, A to Z, each under the Workmap its folder sits in. */
export function workMapTree(processes, titleOf = (p) => p.title) {
  const sorted = [...processes].sort((a, b) =>
    titleOf(a).localeCompare(titleOf(b)),
  );
  const nodes = new Map(sorted.map((p) => [p.id, mapNode(p)]));
  const top = [];
  for (const p of sorted) {
    const node = nodes.get(p.id);
    const home = homeOf(p, processes);
    const parent = home && nodes.get(home.process);
    if (!parent) {
      top.push(node);
      continue;
    }
    const under =
      (home.container && findNode([parent], `${home.process}/${home.container}`)) ||
      parent;
    under.children.push(node);
  }
  return top;
}

/** The places a Workmap is used: each map (or sub-process) that points at
 * it with a reference card. */
export function usedIn(processId, processes) {
  const places = [];
  for (const p of processes)
    for (const c of p.lifecycle?.containers ?? [])
      for (const ref of c.references ?? [])
        if (ref.process === processId)
          places.push({
            process: p.id,
            container: c.parent ? c.id : null,
            map: p.title,
            title: c.parent ? c.title : p.title,
            href: mapHref(p.id, c.parent ? c.id : null),
          });
  return places;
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
  const map = findNode(tree, id);
  if (!map) return [];
  // A Workmap nested in another's folder: open the ones above it too.
  const above = [];
  const climb = (nodes, trail) =>
    nodes.some((node) =>
      node.key === id
        ? (above.push(...trail), true)
        : climb(node.children, [...trail, node.key]),
    );
  climb(tree, []);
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
  found.push(...above);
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
