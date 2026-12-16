export type WorkMapNode = {
  key: string;
  processId: string;
  containerId?: string;
  kind: "map" | "sub" | "step";
  title: string;
  href: string;
  position?: { x: number; y: number };
  children: WorkMapNode[];
};
type TreeContainer = {
  id: string;
  title: string;
  parent: string | null;
  position?: { x: number; y: number };
  references?: { id: string; process: string }[];
  transitions?: {
    id: string;
    title: string;
    position?: { x: number; y: number };
  }[];
};
export type TreeProcess = {
  id: string;
  title: string;
  source?: string;
  steps?: { id: string; title: string }[];
  lifecycle?: { containers: TreeContainer[] };
};
export function mapHref(
  processId: string,
  inside?: string | null,
  step?: string | null,
): string;
export function mapNode(process: TreeProcess): WorkMapNode;
export function workMapTree<P extends TreeProcess>(
  processes: P[],
  titleOf?: (process: P) => string,
): WorkMapNode[];
export function countChildren(node: WorkMapNode): {
  steps: number;
  subs: number;
};
export function countLabel(node: WorkMapNode): string;
export function pathTo(tree: WorkMapNode[], hash: string): string[];
export function homeOf(
  process: TreeProcess,
  processes: TreeProcess[],
): { process: string; container: string | null } | null;
export type UsedInPlace = {
  process: string;
  container: string | null;
  map: string;
  title: string;
  href: string;
};
export function usedIn(processId: string, processes: TreeProcess[]): UsedInPlace[];
