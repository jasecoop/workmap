import { referenceText } from "../../lib/entity-references.mjs";
import brain from "../../lib/brain.ts";
export type Tool = {
  resourceType?: "tool" | "skill" | "asset";
  id: string;
  title: string;
  summary: string;
  url: string;
  body: string;
  source: string;
  status: string;
};
export type Person = {
  id: string;
  title: string;
  summary: string;
  group: string;
  role: string;
  email: string;
  body: string;
  source: string;
  status: string;
};
export const tools = brain.tools as Tool[];
export const people = brain.people as Person[];
export const groups = brain.groups;
// Processes that use a tool, for the whole process or in one of its steps.
export const processUses = (id: string) =>
  brain.processes.filter(
    (p) =>
      (p.tools as string[]).includes(id) ||
      (p.lifecycle?.containers ?? []).some((c) =>
        c.transitions.some((t) => t.tools?.includes(id)),
      ),
  );
// Workflows a person takes part in or owns.
export const personProcesses = (id: string) =>
  brain.processes.filter(
    (p) => (p.people ?? []).includes(id) || p.owner === id,
  );

type Step = {
  tools?: string[];
  by?: string | null;
  agent?: string | null;
  approval?: string | null;
};
export type WorkflowUse = { id: string; title: string; steps: number };
/**
 * Workflows an item is used in, with how many of their steps use it. A
 * workflow that names the item only as a whole counts with no steps.
 */
export function workflowUses(
  inStep: (step: Step) => boolean,
  inWorkflow: (process: (typeof brain.processes)[number]) => boolean = () =>
    false,
): WorkflowUse[] {
  return brain.processes
    .filter((p) => p.process_role !== "company-root")
    .map((p) => ({
      id: p.id,
      title: referenceText(p.title),
      steps: (p.lifecycle?.containers ?? []).reduce(
        (n, c) => n + c.transitions.filter((t) => inStep(t as Step)).length,
        0,
      ),
      whole: inWorkflow(p),
    }))
    .filter((u) => u.steps > 0 || u.whole)
    .map(({ id, title, steps }) => ({ id, title, steps }));
}
export const toolUses = (id: string) =>
  workflowUses(
    (t) => !!t.tools?.includes(id),
    (p) => (p.tools as string[]).includes(id),
  );
export const personUses = (id: string) =>
  workflowUses(
    (t) => t.by === id || t.approval === id,
    (p) => (p.people ?? []).includes(id) || p.owner === id,
  );
export const agentUses = (id: string, processes: string[] = []) =>
  workflowUses(
    (t) => t.agent === id,
    (p) => processes.includes(p.id),
  );
/** Objects whose records live in a tool, from Sources. */
export const toolObjects = (id: string) =>
  (brain.intelligence?.sources ?? []).filter(
    (s) =>
      s.primary?.tool === id ||
      (s.also ?? []).some((a: { tool: string }) => a.tool === id),
  );
