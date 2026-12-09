import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Plus, Search } from "lucide-react";
import brain from "@/lib/brain";
import { referenceText } from "@/lib/entity-references.mjs";
import "./entity-link.css";

type Kind = "department" | "person";
type Option = { id: string; name: string; detail?: string; color?: string };

export function pickerOptions(kind: Kind): Option[] {
  return kind === "department"
    ? brain.groups.map((g) => ({ id: g.id, name: g.name, color: g.color }))
    : brain.people.map((p) => ({
        id: p.id,
        name: referenceText(p.title),
        detail: p.role || undefined,
      }));
}

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

/** A small menu of departments or people, each with its mark, a search box
 * when the list is long, and an action at the bottom to make a new one. */
export function EntityPicker({
  kind,
  value,
  trigger,
  onPick,
  newLabel,
  onNew,
}: {
  kind: Kind;
  value?: string | null;
  trigger: (open: () => void) => ReactNode;
  onPick: (id: string) => void;
  newLabel: string;
  onNew: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !root.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const options = pickerOptions(kind).filter((o) =>
    `${o.name} ${o.detail ?? ""}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const all = pickerOptions(kind).length;
  return (
    <span className="entity-chooser" ref={root}>
      {trigger(() => {
        setQuery("");
        setOpen(true);
      })}
      {open && (
        <div
          className="entity-chooser-menu"
          role="dialog"
          aria-label={newLabel.replace(/^New /, "Choose ")}
        >
          {all > 6 && (
            <label className="entity-chooser-search">
              <Search aria-hidden="true" />
              <input
                autoFocus
                placeholder={`Search ${kind === "department" ? "departments" : "people"}`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          )}
          <ul role="listbox">
            {options.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.id === value}
                  onClick={() => {
                    setOpen(false);
                    onPick(o.id);
                  }}
                >
                  {kind === "department" ? (
                    <span
                      className="entity-link-mark entity-link-dot"
                      aria-hidden="true"
                    >
                      <span
                        style={o.color ? { background: o.color } : undefined}
                      />
                    </span>
                  ) : (
                    <span
                      className="entity-link-mark entity-link-initials"
                      aria-hidden="true"
                    >
                      {initials(o.name)}
                    </span>
                  )}
                  <span className="entity-chooser-name">
                    {o.name}
                    {o.detail && <small>{o.detail}</small>}
                  </span>
                  {o.id === value && (
                    <Check
                      className="entity-chooser-check"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            ))}
            {!options.length && (
              <li className="entity-chooser-empty">
                {all
                  ? "Nothing matches."
                  : `No ${kind === "department" ? "departments" : "people"} yet.`}
              </li>
            )}
          </ul>
          <button
            type="button"
            className="entity-chooser-new"
            onClick={() => {
              setOpen(false);
              onNew();
            }}
          >
            <Plus aria-hidden="true" /> {newLabel}
          </button>
        </div>
      )}
    </span>
  );
}
