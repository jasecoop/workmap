import type { IncomingMessage, ServerResponse } from "node:http";
export type WorkspaceInfo = {
  name: string;
  description: string;
  updated: Record<string, string>;
} & (
  | { cloud?: false; path: string; displayPath: string; workmapFile: string }
  // A cloud workspace has no folder on this computer (ADR 0004).
  | { cloud: true; path: null; displayPath: null; workmapFile: null }
);
export type LinkResult = {
  project: string;
  changes: { path: string; change: "created" | "updated" }[];
};
export function displayPath(path: string, home?: string): string;
export function workspaceInfo(root: string): WorkspaceInfo;
export function workmapMarkdown(root: string, name?: string): string;
export function linkProject(project: string, root: string, name?: string): LinkResult;
export function workspaceHomeMiddleware(
  rootOf?: (id: string) => string,
): (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
