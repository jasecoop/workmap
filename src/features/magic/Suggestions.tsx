// Empty directories suggest what the company's own Markdown already
// mentions, instead of a blank list.
import type { CSSProperties } from "react";
import { Plus } from "lucide-react";
import brain from "@/lib/brain";

const plain = (text: string) =>
  text.replace(/\[\[[^|\]]*\|?([^\]]*)\]\]/g, "$1").trim();

type Mention = { name: string; process: string };

export function mentionedPeople(): Mention[] {
  const found = new Map<string, Mention>();
  const known = new Set(
    brain.people.flatMap((p) => [p.title.toLowerCase(), p.role.toLowerCase()]),
  );
  for (const p of brain.processes) {
    const names = [
      p.owner,
      ...(p.people ?? []),
      ...p.steps.map((s) => (s as { responsible?: string }).responsible),
    ];
    for (const raw of names) {
      if (typeof raw !== "string" || !raw.trim()) continue;
      const name = plain(raw);
      if (!known.has(name.toLowerCase()) && !found.has(name.toLowerCase()))
        found.set(name.toLowerCase(), { name, process: plain(p.title) });
    }
  }
  return [...found.values()];
}

export function mentionedTools(): Mention[] {
  const known = new Set(brain.tools.map((t) => t.id));
  const found = new Map<string, Mention>();
  for (const p of brain.processes) {
    const ids = [
      ...p.tools,
      ...p.steps.flatMap((s) => s.tools ?? []),
      ...(p.lifecycle?.containers ?? []).flatMap((c) =>
        c.transitions.flatMap((t) => t.tools ?? []),
      ),
    ];
    for (const id of ids)
      if (id && !known.has(id) && !found.has(id))
        found.set(id, {
          name: id
            .replace(/^tool\./, "")
            .replace(/[-_.]+/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase()),
          process: plain(p.title),
        });
  }
  return [...found.values()];
}

export function Suggestions({
  items,
  noun,
  onAdd,
}: {
  items: Mention[];
  noun: string;
  onAdd: () => void;
}) {
  if (!items.length) return null;
  return (
    <div className="magic-suggestions">
      <p>Your Workmaps already mention these. Add one?</p>
      <ul>
        {items.slice(0, 4).map((item, i) => (
          <li key={item.name} style={{ "--magic-order": i } as CSSProperties}>
            <button type="button" onClick={onAdd} title={`Add ${noun}`}>
              <Plus size={13} aria-hidden="true" />
              <span>
                <strong>{item.name}</strong>
                <small>in {item.process}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
