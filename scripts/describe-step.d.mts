import type { IncomingMessage, ServerResponse } from "node:http";

export type LocalAI = { id: "claude" | "codex"; name: string; command: string };
export function detectAI(
  env?: Record<string, string | undefined>,
  has?: (command: string) => boolean,
): LocalAI | null;
export function describeStepMiddleware(options?: {
  rootOf?: (id: string) => string;
  ai?: LocalAI | null;
  ask?: (ai: LocalAI, prompt: string, options: { cwd: string }) => Promise<unknown>;
}): (req: IncomingMessage, res: ServerResponse, next: () => void) => Promise<void>;
