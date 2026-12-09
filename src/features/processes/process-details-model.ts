// The editable shape of a workflow's details page, and how it maps to the
// fields saved in its process.md. Kept free of React so it can be tested.
import type { OpenQuestion } from "@/lib/brain";

export type CardLink = { person?: string; group?: string; tool?: string };
export type DetailCard = {
  id: string;
  title: string;
  object: string | null;
  supplied_by?: string[];
  received_by?: string[];
} & CardLink;
export type SipocDraft = {
  suppliers: DetailCard[];
  inputs: DetailCard[];
  outputs: DetailCard[];
  customers: DetailCard[];
};
export type DetailsDraft = {
  title: string;
  summary: string;
  purpose: string;
  trigger: string;
  group: string | null;
  owner: string | null;
  prerequisites: string[];
  exceptions: string[];
  controls: string[];
  sipoc: SipocDraft;
  open_questions: OpenQuestion[];
  clarification: string;
};

// Guidance is written as short bullet lines (one idea per line). Older files
// hold a paragraph; it shows as one line until someone splits it.
export function lines(text: string | undefined | null): string[] {
  return (text ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter(Boolean);
}
// A new workflow's file holds only what was filled in.
export function createFields(draft: DetailsDraft) {
  const all = fieldsFrom({
    ...draft,
    summary: draft.summary.trim() || "Not described yet.",
  }) as Record<string, unknown>;
  const keep = new Set(["title", "summary", "trigger", "sipoc"]);
  return Object.fromEntries(
    Object.entries(all).filter(
      ([key, value]) =>
        keep.has(key) ||
        (value !== null &&
          value !== "" &&
          !(Array.isArray(value) && value.length === 0)),
    ),
  );
}

// Only what changed, so saving leaves the rest of the file exactly as it was.
export function changedFields(draft: DetailsDraft, initial: DetailsDraft) {
  const next = fieldsFrom(draft) as Record<string, unknown>;
  const before = fieldsFrom(initial) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key]),
    ),
  );
}

// A readable, unique ID for a new record: "Quote a new customer" →
// "quote-a-new-customer", then "-2" and so on if it's taken.
export function slugId(title: string, taken: Iterable<string>, prefix = "") {
  const base =
    prefix +
    (title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/^(?=[^a-z])/, "item-")
      .slice(0, 60) || "item");
  const used = new Set(taken);
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  return id;
}

export const emptyDraft = (): DetailsDraft => ({
  title: "",
  summary: "",
  purpose: "",
  trigger: "",
  group: null,
  owner: null,
  prerequisites: [],
  exceptions: [],
  controls: [],
  sipoc: { suppliers: [], inputs: [], outputs: [], customers: [] },
  open_questions: [],
  clarification: "",
});

type Source = {
  title: string;
  summary: string;
  purpose?: string;
  trigger: { description: string };
  group?: string | null;
  owner: string | null;
  prerequisites?: string;
  exceptions?: string;
  controls?: string;
  clarification?: string;
  open_questions?: OpenQuestion[];
  sipoc: Record<keyof SipocDraft, unknown[]>;
};
export function draftFrom(process: Source): DetailsDraft {
  return {
    title: process.title,
    summary: process.summary,
    purpose: process.purpose ?? "",
    trigger: process.trigger.description,
    group: process.group ?? null,
    owner: process.owner ?? null,
    prerequisites: lines(process.prerequisites),
    exceptions: lines(process.exceptions),
    controls: lines(process.controls),
    sipoc: {
      suppliers: process.sipoc.suppliers as DetailCard[],
      inputs: process.sipoc.inputs as DetailCard[],
      outputs: process.sipoc.outputs as DetailCard[],
      customers: process.sipoc.customers as DetailCard[],
    },
    open_questions: process.open_questions ?? [],
    clarification: process.clarification ?? "",
  };
}

// Only the fields a person can edit here; everything else in the file stays.
export function fieldsFrom(draft: DetailsDraft) {
  const strip = (card: DetailCard) =>
    Object.fromEntries(
      Object.entries(card).filter(([, value]) => value !== undefined),
    );
  return {
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    purpose: draft.purpose.trim(),
    trigger: { kind: "manual", description: draft.trigger.trim() },
    group: draft.group,
    owner: draft.owner,
    // Written as YAML lists: one short point per line.
    prerequisites: draft.prerequisites.map((x) => x.trim()).filter(Boolean),
    exceptions: draft.exceptions.map((x) => x.trim()).filter(Boolean),
    controls: draft.controls.map((x) => x.trim()).filter(Boolean),
    sipoc: {
      suppliers: draft.sipoc.suppliers.map(strip),
      inputs: draft.sipoc.inputs.map(strip),
      outputs: draft.sipoc.outputs.map(strip),
      customers: draft.sipoc.customers.map(strip),
    },
    open_questions: draft.open_questions,
    clarification: draft.clarification,
  };
}

// Questions still waiting for an answer, including the older single-text
// "clarification" field, which shows as one question.
export function openQuestions(draft: DetailsDraft) {
  return [
    ...(draft.clarification.trim()
      ? [{ id: "", question: draft.clarification.trim(), for: null } as const]
      : []),
    ...draft.open_questions.filter((q) => !q.answer.trim()),
  ];
}

// Answering resolves a question in the file: it keeps the question, the
// answer and the date. The legacy text becomes a proper entry first.
export function answer(
  draft: DetailsDraft,
  id: string,
  text: string,
  today = new Date().toISOString().slice(0, 10),
): DetailsDraft {
  if (!id) {
    const entry = {
      id: slugId(
        "question",
        draft.open_questions.map((q) => q.id),
      ),
      question: draft.clarification.trim(),
      for: null,
      answer: text.trim(),
      answered_at: today,
    };
    return {
      ...draft,
      clarification: "",
      open_questions: [...draft.open_questions, entry],
    };
  }
  return {
    ...draft,
    open_questions: draft.open_questions.map((q) =>
      q.id === id ? { ...q, answer: text.trim(), answered_at: today } : q,
    ),
  };
}
export function dismiss(draft: DetailsDraft, id: string): DetailsDraft {
  return id
    ? {
        ...draft,
        open_questions: draft.open_questions.filter((q) => q.id !== id),
      }
    : { ...draft, clarification: "" };
}

// Removing a supplier or customer also removes it from the inputs or outputs
// that pointed at it, so the file stays valid.
export function removeCard(
  draft: DetailsDraft,
  kind: keyof SipocDraft,
  id: string,
): DetailsDraft {
  const sipoc = {
    ...draft.sipoc,
    [kind]: draft.sipoc[kind].filter((c) => c.id !== id),
  };
  if (kind === "suppliers")
    sipoc.inputs = sipoc.inputs.map((c) => ({
      ...c,
      supplied_by: (c.supplied_by ?? []).filter((ref) => ref !== id),
    }));
  if (kind === "customers")
    sipoc.outputs = sipoc.outputs.map((c) => ({
      ...c,
      received_by: (c.received_by ?? []).filter((ref) => ref !== id),
    }));
  return { ...draft, sipoc };
}
