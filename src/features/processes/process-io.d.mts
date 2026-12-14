export type IOSource =
  | { kind: "person" | "department" | "object"; id: string }
  | { kind: "name"; label: string };

export type ProcessIO = {
  /** The object the map moves through its states. */
  object: string | null;
  /** Its first state. */
  start: string | null;
  /** Its end states. */
  ends: string[];
  /** Who or what starts the work. */
  from: IOSource[];
  /** Workmaps this one comes from, and goes to. */
  comesFrom: string[];
  goesTo: string[];
};

type IOProcess = {
  id: string;
  lifecycle?: { containers: unknown[] } | null;
};

export function processIO(
  process: IOProcess,
  processes: IOProcess[],
): ProcessIO | null;
