// What each step card on a process map shows. Each person picks their own
// from the Display menu, top right of the map, like choosing the fields a
// card shows in a board view. Saved in this browser only.
import { useEffect, useState } from "react";
import { scopedKey } from "@/lib/brain";

export const CARD_FIELDS = [
  { key: "inputs", label: "Inputs", help: "Objects the step reads" },
  { key: "outputs", label: "Outputs", help: "What it changes, and to what" },
  { key: "tools", label: "Tools" },
  { key: "doneBy", label: "Who does it", help: "Human or AI" },
  { key: "owner", label: "Owner", help: "An area or a person" },
  { key: "approvals", label: "Approvals" },
  { key: "file", label: "Instructions file" },
  {
    key: "checklist",
    label: "Checklist",
    help: "What a step still needs, in its window and at the foot of the map",
  },
] as const;

export type CardField = (typeof CARD_FIELDS)[number]["key"];
export type CardDisplay = Record<CardField, boolean>;

const all = (on: boolean) =>
  Object.fromEntries(CARD_FIELDS.map((f) => [f.key, on])) as CardDisplay;

export const PRESETS = {
  simple: { ...all(false), doneBy: true, checklist: true },
  everything: all(true),
} satisfies Record<string, CardDisplay>;

// Until someone changes it: In → Out, who does and owns it, and the rest
// cards showed before.
export const DEFAULT_DISPLAY: CardDisplay = {
  ...all(false),
  inputs: true,
  outputs: true,
  tools: true,
  doneBy: true,
  owner: true,
  approvals: true,
  file: true,
  checklist: true,
};

export function presetOf(display: CardDisplay) {
  const same = (preset: CardDisplay) =>
    CARD_FIELDS.every((f) => preset[f.key] === display[f.key]);
  if (same(PRESETS.simple)) return "simple";
  if (same(PRESETS.everything)) return "everything";
  return "custom";
}

const storageKey = () => scopedKey("workmap.card-display");

function load(): CardDisplay {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey()) ?? "null");
    if (saved && typeof saved === "object") {
      const next = { ...DEFAULT_DISPLAY };
      for (const f of CARD_FIELDS)
        if (typeof saved[f.key] === "boolean") next[f.key] = saved[f.key];
      return next;
    }
  } catch {
    /* Storage unavailable: use the defaults. */
  }
  return DEFAULT_DISPLAY;
}

export function useCardDisplay() {
  const [display, setDisplay] = useState(load);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey(), JSON.stringify(display));
    } catch {
      /* Not saved; the choice still applies until the page reloads. */
    }
  }, [display]);
  return [display, setDisplay] as const;
}
