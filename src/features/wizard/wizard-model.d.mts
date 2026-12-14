import type {
  Lifecycle,
  LifecycleTransition,
  ProcessContainer,
} from "../processes/lifecycle-types";

export type StepLine = { id: string; title: string; kind: "action" | "process" };
export type WizardDraft = {
  title: string;
  group: string | null;
  audience: "me" | "team" | "agent";
  trigger: string;
  done: string;
  stopped: string;
  steps: StepLine[];
};
export const ROOT: string;
export const REVIEW_ROOM: number;
export function emptyDraft(): WizardDraft;
export function lineId(): string;
export function stepsOf(draft: WizardDraft): StepLine[];
export function soundsBig(title: string): boolean;
export function buildLifecycle(draft: WizardDraft): Lifecycle;
export function actionsOf(model: Lifecycle): LifecycleTransition[];
export function processesOf(model: Lifecycle): ProcessContainer[];
export function patchStep(
  model: Lifecycle,
  id: string,
  change:
    | Partial<LifecycleTransition>
    | ((step: LifecycleTransition) => LifecycleTransition),
): Lifecycle;
export function shiftAfter(
  model: Lifecycle,
  at: { x: number; y: number },
  by: number,
): Lifecycle;
export function rowDirection(at: { x: number; y: number }): 1 | -1;
export function relink(model: Lifecycle, from: string, to: string): Lifecycle;
export function linesOf(text: string): string[];
export function mentionsIn<T extends { title: string }>(
  text: string,
  known: T[],
): T[];
export function summaryOf(draft: WizardDraft): string;
export function withReview(model: Lifecycle, actionId: string): Lifecycle;
export function mergeLifecycle(
  previous: Lifecycle | null,
  next: Lifecycle,
): Lifecycle;
export function listFromMap(
  draft: WizardDraft,
  before: Lifecycle,
  after: Lifecycle,
): WizardDraft;
