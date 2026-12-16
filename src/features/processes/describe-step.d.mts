import type { CanvasPosition, ProcessContainer } from "./lifecycle-types";

export type Insertion = {
  from: string | null;
  to: string | null;
  needs: "before" | "after" | null;
  edge: { id: string; side: "in" | "out" } | null;
};
export type DraftStep = {
  kind: "action" | "review";
  title: string;
  who: "human" | "ai" | null;
  by: string | null;
  agent: string | null;
  tools: string[];
  inputs: string[];
  outputs: { object: string; state?: string }[];
  instructions: string;
  status_after: string | null;
};
export type StepDraft = {
  why: string;
  status_before: string | null;
  steps: DraftStep[];
};
export const draftSchema: Record<string, unknown>;
export function insertionFor(
  container: ProcessContainer,
  edgeId: string | null,
): Insertion;
export function cleanDraft(
  raw: unknown,
  catalogue: {
    doers: string[];
    agents: string[];
    tools: string[];
    objects: string[];
    mapObject: string | null;
  },
): StepDraft;
export function applyDraft(
  container: ProcessContainer,
  draft: StepDraft,
  options: {
    insertion: Insertion;
    position?: CanvasPosition;
    makeId: () => string;
    allowed?: string[] | null;
  },
): {
  container: ProcessContainer;
  added: { transitions: string[]; states: string[] };
};
