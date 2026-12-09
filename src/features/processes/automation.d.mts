export type AutomationLevel = "manual" | "assisted" | "automated";
export type AutomationFilter = "all" | "left" | "automated";
type StepLike = {
  trigger?: string;
  automation?: string | null;
  automation_potential?: string | null;
};
export const LEVELS: AutomationLevel[];
export const LEVEL_LABELS: Record<AutomationLevel, string>;
export function levelOf(step: StepLike): AutomationLevel;
export function potentialOf(step: StepLike): AutomationLevel;
export function isCountedStep(step: StepLike): boolean;
export function matchesFilter(step: StepLike, filter: AutomationFilter): boolean;
export function automationSummary(steps: StepLike[]): {
  total: number;
  counts: Record<AutomationLevel, number>;
  left: number;
  score: number;
  potential: number;
};
export function processSteps<T extends StepLike>(
  lifecycle: { containers?: { transitions?: T[] }[] } | null | undefined,
): T[];
