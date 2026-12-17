// A small tick the first time a gap in a definition has been filled in.
import { Check } from "lucide-react";
import { wasFilledIn } from "./freshness";

// Shown next to a section title when that section was empty last time.
export function FilledTick({ section }: { section: string }) {
  if (!wasFilledIn(section)) return null;
  return (
    <span className="magic-filled" title="Filled in since you last looked">
      <Check size={11} strokeWidth={3} aria-hidden="true" />
      <span className="sr-only">Filled in since you last looked</span>
    </span>
  );
}
