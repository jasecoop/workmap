import type {
  Lifecycle,
  LifecycleTransition,
  ProcessDecision,
} from "./lifecycle-types";

export type PromptFile = { path: string; text: string };
export function ownsFile(
  file: string | null | undefined,
  folder: "decisions" | "instructions",
  processId: string,
): boolean;
export function decisionPrompt(decision: ProcessDecision): string;
export function rulesFromPrompt(text: string | undefined): string[];
export function stepPrompt(step: LifecycleTransition): string;
export function descriptionFromPrompt(text: string | undefined): string;
export function withPromptFiles(
  processId: string,
  lifecycle: Lifecycle,
): { lifecycle: Lifecycle; files: PromptFile[] };
