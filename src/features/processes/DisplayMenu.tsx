// The Display button, top right of a process map: choose what step cards
// show. Presets first, then a switch per row.
import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CARD_FIELDS,
  PRESETS,
  presetOf,
  type CardDisplay,
} from "./card-display";

const presets = [
  ["simple", "Simple"],
  ["custom", "Custom"],
  ["everything", "Everything"],
] as const;

export function DisplayMenu({
  display,
  onChange,
}: {
  display: CardDisplay;
  onChange: (display: CardDisplay) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node))
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const current = presetOf(display);
  return (
    <div className="process-palette-anchor" ref={ref}>
      <Button
        size="sm"
        variant="ghost"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        <SlidersHorizontal size={15} />
        Display
      </Button>
      {open && (
        <div className="display-menu" role="dialog" aria-label="Show on cards">
          <p className="display-menu-title">Show on cards</p>
          <div className="display-menu-presets" role="group" aria-label="Preset">
            {presets.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={current === key}
                disabled={key === "custom"}
                onClick={() => key !== "custom" && onChange(PRESETS[key])}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="display-menu-group">Steps</p>
          {CARD_FIELDS.map((field) => (
            <label key={field.key} className="display-menu-row">
              <span>
                {field.label}
                {"help" in field && <small>{field.help}</small>}
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={display[field.key]}
                onChange={(e) =>
                  onChange({ ...display, [field.key]: e.target.checked })
                }
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
