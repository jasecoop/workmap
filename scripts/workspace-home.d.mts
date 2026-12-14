import type { IncomingMessage, ServerResponse } from "node:http";
export type WorkspaceInfo = {
  name: string;
  description: string;
  path: string;
  displayPath: string;
  updated: Record<string, string>;
  workmapFile: string;
};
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
