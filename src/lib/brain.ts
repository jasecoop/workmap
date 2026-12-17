import type { AgentProfile } from "../features/agents/agent-types";
import type { WorkItem } from "./work-types";
import type { Lifecycle, StepFile } from "../features/processes/lifecycle-types";
import demo from "../generated/brain.json" with { type: "json" };
import type { ObjectSources } from "../features/intelligence/sources-model";
import type { Overview } from "../features/overview/overview-types";
type Tool = {
  resourceType?: "tool" | "skill" | "asset";
  id: string;
  title: string;
  summary: string;
  url: string;
  body: string;
  source: string;
  status: string;
};
type Person = {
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
export type OpenQuestion = {
  id: string;
  question: string;
  for: string | null;
  answer: string;
  answered_at: string | null;
};
type Process = Omit<
  (typeof demo.processes)[number],
  | "tools"
  | "steps"
  | "example"
  | "lifecycle"
  | "process_role"
  | "owner"
  | "group"
  | "open_questions"
> & {
  open_questions: OpenQuestion[];
  owner: string | null;
  group?: string | null;
  process_role?: "company-root" | "process";
  lifecycle?: Lifecycle;
  tools: string[];
  definition_stage?: string;
  people?: string[];
  cadence?: string;
  example?: boolean;
  steps: (Omit<
    (typeof demo.processes)[number]["steps"][number],
    "automation" | "tools" | "approval_required"
  > & {
    tools: string[];
    approval_required: boolean;
    automation: {
      mode: "demo";
      trigger: string;
      operation: string;
      result: string;
      on_failure: string;
    } | null;
  })[];
};
type AgentState = Omit<typeof demo.agent, "work"> & {
  work: WorkItem[];
};
export type Brain = Omit<
  typeof demo,
  | "tools"
  | "people"
  | "processes"
  | "overview"
  | "agent"
  | "agents"
  | "intelligence"
  | "stepFiles"
> & {
  /** Each step file, by process ID and container/step ID. */
  stepFiles?: Record<string, Record<string, StepFile>>;
  intelligence?: { sources: ObjectSources[] };
  agent: AgentState;
  agents: AgentProfile[];
  overview: Overview | null;
  presentation?: {
    layoutRevision: string;
    notice: string;
    initialMinZoom?: number;
  };
  tools: Tool[];
  people: Person[];
  processes: Process[];
};
let brain = demo as Brain;
export let companyId = "footwear-example";
export let companyName = "Footwear example";
export let companies = [{ id: companyId, name: companyName }];
export const scopedKey = (key: string) => `${key}:${companyId}`;
// A Workmap link (/m/<id>) shows one Workmap, view only (ADR 0002). The map
// it gets holds only that Workmap and what it references.
export let viewOnly = false;
export let sharedWorkmap: string | null = null;
const linkId = () => window.location.pathname.match(/^\/m\/([A-Za-z0-9_-]{8,64})\/?$/)?.[1] ?? null;
async function loadLink(id: string) {
  const response = await fetch(`/api/links/${id}`, { cache: "no-store" });
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? "This link isn't shared any more, or it was never shared. Ask the person who sent it."
        : "Could not open this Workmap. Try again in a moment.",
    );
  const shared = (await response.json()) as { title: string; workmap: string; brain: Brain };
  brain = shared.brain;
  companyId = `link-${id}`;
  companyName = shared.title;
  companies = [];
  viewOnly = true;
  sharedWorkmap = shared.workmap;
  document.documentElement.dataset.viewOnly = "true";
  // Nothing on a view-only page can change files: say so rather than fail.
  const fetchFirst = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method !== "GET" && method !== "HEAD")
      return Promise.resolve(
        new Response(JSON.stringify({ error: "This is a view-only link. Nothing here can be changed." }), {
          status: 403,
          headers: { "content-type": "application/json" },
        }),
      );
    return fetchFirst(input, init);
  };
}
export const snapshotUrl = () =>
  `/api/brain/snapshot?company=${encodeURIComponent(companyId)}`;
export async function refreshCompanySnapshot() {
  const requestedCompany = companyId;
  const response = await fetch(snapshotUrl(), { cache: "no-store" });
  if (!response.ok)
    throw new Error(
      "Could not update Activity. Try refreshing the action list.",
    );
  const next = (await response.json()) as Brain & { company: string };
  if (companyId !== requestedCompany || next.company !== requestedCompany)
    throw new Error("The company changed while updating Activity.");
  brain = next;
  return next;
}
export async function loadCompany() {
  const link = linkId();
  if (link) return loadLink(link);
  const requested = new URLSearchParams(window.location.search).get("company");
  let saved: string | null = null;
  try {
    saved = localStorage.getItem("workmap.company");
  } catch {
    /* URL remains available. */
  }
  companyId = requested ?? saved ?? "footwear-example";
  const response = await fetch("/api/companies");
  if (
    !response.ok ||
    !response.headers.get("content-type")?.includes("application/json")
  ) {
    if (companyId !== "footwear-example")
      throw new Error(
        "Workmap isn’t running for this folder. Start it with npx workmap <folder> and reload.",
      );
    return;
  }
  companies = await response.json();
  // A folder opened on its own is the only company: open it whatever was
  // saved in this browser before.
  const selected =
    companies.find((c) => c.id === companyId) ??
    (companies.length === 1 && !requested ? companies[0] : undefined);
  if (selected) companyId = selected.id;
  if (!selected)
    throw new Error(
      "Workspace not found. Choose one from the workspace menu, or check the link.",
    );
  companyName = selected.name;
  const snapshot = await fetch(snapshotUrl());
  if (!snapshot.ok)
    throw new Error(
      (await snapshot.json()).error ?? "Could not load company files.",
    );
  const next = await snapshot.json();
  if (next.company !== companyId)
    throw new Error(
      "The returned workspace doesn't match the one you chose. Reload to try again.",
    );
  brain = next as Brain;
}
// After a rename, show the new name without reloading.
export function setCompanyName(name: string) {
  companyName = name;
  companies = companies.map((c) => (c.id === companyId ? { ...c, name } : c));
}
export function switchCompany(id: string) {
  if (!companies.some((c) => c.id === id) || id === companyId) return;
  try {
    localStorage.setItem("workmap.company", id);
  } catch {
    /* URL persists this selection. */
  }
  const url = new URL(window.location.href);
  url.searchParams.set("company", id);
  url.hash = "/processes";
  window.location.assign(url);
}
export { brain as default };
