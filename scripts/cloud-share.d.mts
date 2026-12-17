import type { IncomingMessage, ServerResponse } from "node:http";
export type ShareLink = { id: string; url: string; published: string };
export type ShareStatus = {
  cloud: string | null;
  signedIn: boolean;
  email: string | null;
  link: ShareLink | null;
  moved: ShareMoved | null;
  title?: string;
  workmaps?: number;
  records?: number;
};
export type ShareMoved = { workspace: string; url: string; movedAt: string; skipped: string[] };
export type ShareConnect = { attempt: string; userCode: string; verifyUrl: string; interval: number };
export function cloudAddress(env?: Record<string, string | undefined>): string | null;
export function cloudShareMiddleware(
  rootOf?: (id: string) => string,
  share?: unknown,
): (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
export type CloudWorkspaceList = {
  cloud: string | null;
  signedIn: boolean;
  workspaces: { id: string; name: string; role: "owner" | "edit" | "read"; url: string }[];
};
