// "Who asks" on a "Someone asks for it" trigger: type to pick an area,
// a person or an object (e.g. a customer), or add any other name.
import { useId, useMemo, useRef, useState } from "react";
import { Box, Plus, User, Users, X } from "lucide-react";
import brain from "../../lib/brain";
import type { StartAsker } from "./lifecycle-types";

type Kind = "group" | "person" | "object";
type Option = { kind: Kind; id: string; label: string };

const GROUPS: { kind: Kind; heading: string }[] = [
  { kind: "group", heading: "Areas" },
  { kind: "person", heading: "People" },
  { kind: "object", heading: "Objects" },
];

const allOptions = (): Option[] => [
  ...brain.groups.map((g) => ({
    kind: "group" as const,
    id: g.id,
    label: g.name,
  })),
  ...brain.people.map((p) => ({
    kind: "person" as const,
    id: p.id,
    label: p.title,
  })),
  ...brain.objects.map((o) => ({
    kind: "object" as const,
    id: o.id,
    label: o.name,
  })),
];

const kindOf = (a: StartAsker): Kind | "name" =>
  a.person ? "person" : a.group ? "group" : a.object ? "object" : "name";

export function askerName(a: StartAsker) {
  if (a.person)
    return brain.people.find((p) => p.id === a.person)?.title ?? a.person;
  if (a.group)
    return brain.groups.find((g) => g.id === a.group)?.name ?? a.group;
  if (a.object)
    return brain.objects.find((o) => o.id === a.object)?.name ?? a.object;
  return a.name ?? "";
}

function KindIcon({ kind }: { kind: Kind | "name" }) {
  if (kind === "group") return <Users aria-hidden="true" />;
  if (kind === "object") return <Box aria-hidden="true" />;
  return <User aria-hidden="true" />;
}

export function AskerInput({
  value,
  onChange,
}: {
  value: StartAsker[];
  onChange: (value: StartAsker[]) => void;
}) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const options = useMemo(() => allOptions(), []);

  const taken = new Set(
    value.map((a) =>
      kindOf(a) === "name"
        ? `name:${(a.name ?? "").toLowerCase()}`
        : `${kindOf(a)}:${a.person ?? a.group ?? a.object}`,
    ),
  );
  const needle = text.trim().toLowerCase();
  const matches = options.filter(
    (o) =>
      !taken.has(`${o.kind}:${o.id}`) &&
      (!needle || o.label.toLowerCase().includes(needle)),
  );
  // Grouped in a fixed order, so the keyboard order matches what's shown.
  const grouped = GROUPS.map((g) => ({
    ...g,
    items: matches.filter((o) => o.kind === g.kind),
  })).filter((g) => g.items.length);
  const ordered = grouped.flatMap((g) => g.items);
  const exact = options.some((o) => o.label.toLowerCase() === needle);
  const canAddName =
    needle.length > 0 && !exact && !taken.has(`name:${needle}`);
  const count = ordered.length + (canAddName ? 1 : 0);
  const current = count ? Math.min(active, count - 1) : -1;

  const add = (asker: StartAsker) => {
    onChange([...value, asker]);
    setText("");
    setActive(0);
    input.current?.focus();
  };
  const choose = (index: number) => {
    const option = ordered[index];
    if (option) add({ [option.kind]: option.id });
    else if (canAddName) add({ name: text.trim() });
  };

  return (
    <div className="window-chips asker-input">
      {value.map((a, i) => (
        <span key={i} className="window-chip asker-chip">
          <KindIcon kind={kindOf(a)} />
          {askerName(a)}
          <button
            type="button"
            aria-label={`Remove ${askerName(a)}`}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            <X />
          </button>
        </span>
      ))}
      <div className="asker-combobox">
        <input
          ref={input}
          role="combobox"
          aria-label="Add who asks"
          aria-expanded={open && count > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && current >= 0 ? `${listId}-${current}` : undefined
          }
          className="asker-combobox-input"
          placeholder={
            value.length ? "Add another…" : "Type an area, person or object…"
          }
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActive(count ? (current + 1) % count : 0);
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive(count ? (current - 1 + count) % count : 0);
            } else if (event.key === "Enter") {
              if (open && current >= 0) {
                event.preventDefault();
                choose(current);
              }
            } else if (event.key === "Escape") {
              if (open) {
                event.preventDefault();
                event.stopPropagation();
                setOpen(false);
              }
            } else if (event.key === "Backspace" && !text && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
        />
        {open && count > 0 && (
          <ul id={listId} role="listbox" className="asker-listbox">
            {grouped.map((g) => (
              <li key={g.kind} role="presentation">
                <div className="asker-listbox-heading" aria-hidden="true">
                  {g.heading}
                </div>
                <ul role="group" aria-label={g.heading}>
                  {g.items.map((o) => {
                    const index = ordered.indexOf(o);
                    return (
                      <li
                        key={`${o.kind}:${o.id}`}
                        id={`${listId}-${index}`}
                        role="option"
                        aria-selected={index === current}
                        className="asker-option"
                        // Keep focus in the input so the list stays open.
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => choose(index)}
                      >
                        <KindIcon kind={o.kind} />
                        {o.label}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
            {canAddName && (
              <li
                id={`${listId}-${ordered.length}`}
                role="option"
                aria-selected={current === ordered.length}
                className="asker-option asker-option-new"
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(ordered.length)}
                onClick={() => choose(ordered.length)}
              >
                <Plus aria-hidden="true" />
                Add “{text.trim()}”
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
