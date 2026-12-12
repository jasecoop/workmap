import type { Connect } from "vite";
export function fileHash(text: string): string;
export function insideFolder(root: string, path: string): string | null;
export function revealMiddleware(
  rootOf: (company: string) => string,
): Connect.NextHandleFunction;
