import type { LifecycleTransition } from "./lifecycle-types";

export type Who = "human" | "ai";
export type FinishPart = { key: string; label: string; done: boolean };
export const AI_APPS: string[];
export const REVIEW_CHANNELS: [ReviewChannel, string][];
export type ReviewChannel = "slack" | "email" | "tool" | "in-person";
export function isReview(step: LifecycleTransition): boolean;
export function whoOf(step: LifecycleTransition): Who | null;
export function reviewOf(
  steps: LifecycleTransition[],
  actionId: string,
): LifecycleTransition | undefined;
export function finishParts(step: LifecycleTransition): FinishPart[];
export function isFinished(step: LifecycleTransition): boolean;
export function readiness(steps: LifecycleTransition[]): {
  total: number;
  ready: number;
  toFinish: number;
};
export function addReview(
  steps: LifecycleTransition[],
  actionId: string,
  id: string,
  reviewer: string,
): LifecycleTransition[];
export function removeReview(
  steps: LifecycleTransition[],
  reviewId: string,
): LifecycleTransition[];
export function setWho(
  step: LifecycleTransition,
  who: Who,
  id?: string | null,
  kind?: "agent" | "skill" | "app",
): LifecycleTransition;
