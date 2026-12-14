import type { WorkMapNode } from "./work-map-tree.mjs";
export type PreviewNode = {
  kind: "start" | "step" | "state" | "sub";
  label: string;
};
export function previewNodes(process: unknown, limit?: number): PreviewNode[];
export function totalSteps(node: WorkMapNode): number;
export function updatedLabel(iso: string, now?: Date): string;
