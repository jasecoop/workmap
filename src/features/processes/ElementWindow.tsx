// Centred windows for adding and editing map elements (Paper board ⑩): an
// icon tile in the element's card colour, a title and one line of help,
// plain fields, then Cancel and a dark primary button.
import { useEffect, useRef, type ReactNode } from "react";
import {
  ArrowRight,
  Diamond,
  Play,
  Plus,
  Square,
  StickyNote,
  Workflow,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import "./element-window.css";

export type ElementTone =
  | "trigger"
  | "state"
  | "action"
  | "automation"
  | "subprocess"
  | "workflow"
  | "settings"
  | "decision"
  | "sticky";

export const ELEMENT_TYPES: {
  kind:
    | "start"
    | "state"
    | "action"
    | "automation"
    | "subprocess"
    | "reference"
    | "decision"
    | "sticky";
  tone: ElementTone;
  icon: LucideIcon;
  title: string;
  help: string;
}[] = [
  {
    kind: "start",
    tone: "trigger",
    icon: Play,
    title: "Trigger",
    help: "What kicks the work off",
  },
  {
    kind: "state",
    tone: "state",
    icon: Square,
    title: "State",
    help: 'A stage the work can be in, like "Approved"',
  },
  {
    kind: "action",
    tone: "action",
    icon: ArrowRight,
    title: "Action",
    help: "Something that happens moves the work on",
  },
  {
    kind: "automation",
    tone: "automation",
    icon: Zap,
    title: "Automation",
    help: "A step an agent or a tool does for you",
  },
  {
    kind: "decision",
    tone: "decision",
    icon: Diamond,
    title: "Decision",
    help: "A question with answers, like Yes or No, each leading somewhere",
  },
  {
    kind: "subprocess",
    tone: "subprocess",
    icon: Workflow,
    title: "Process",
    help: "A smaller process inside this one",
  },
  {
    kind: "reference",
    tone: "workflow",
    icon: Workflow,
    title: "Existing process",
    help: "Reuse a process you've already mapped",
  },
  {
    kind: "sticky",
    tone: "sticky",
    icon: StickyNote,
    title: "Sticky note",
    help: "A note you can put anywhere on the map",
  },
];

// What you can add to a map. Automation is no longer its own element: an
// action says who does it (Done by), so automated steps are actions too.
// Existing automation steps still open with their own window.
export const ADDABLE_TYPES = ELEMENT_TYPES.filter(
  (t) => t.kind !== "automation",
);

export function ElementWindow({
  tone,
  icon: Icon,
  title,
  help,
  onClose,
  children,
  footer,
  wide,
  size,
  eyebrow,
  heading,
  bare,
  drawer,
}: {
  tone: ElementTone;
  icon: LucideIcon;
  title: string;
  help: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** "step": the large two-column step window. "focus": one column, for
   * actions and decisions, whose main text is in the window itself. */
  size?: "step" | "focus" | "action";
  /** "action": the Action window (Paper: "Workmap · action window review",
   * ⑤), which draws its own header on each side, so `bare` is set too. */
  bare?: boolean;
  /** Opens as a drawer from the right, full height, over half the page,
   * so the map stays in view beside it. */
  drawer?: boolean;
  /** A small line above the heading, for example "Action · Get paid". */
  eyebrow?: string;
  /** Replaces the title and help, for example with an editable name. */
  heading?: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  // Escape closes the window. The latest onClose is kept in a ref, so a
  // re-render (every keystroke) doesn't re-run the focus below.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    // A menu open inside the window closes first.
    const key = (e: KeyboardEvent) =>
      e.key === "Escape" && !document.querySelector(".card-menu, .aw-menu") && close.current();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  // When the window opens, focus the first field so typing works straight
  // away; otherwise the window itself, so no control shows a focus ring
  // before it's used. The step window opens on its content: its first field
  // is a dropdown that shouldn't look selected.
  useEffect(() => {
    const body = panel.current?.querySelector(":scope > :not(header)");
    const field =
      panel.current?.dataset.size === "step" || panel.current?.dataset.size === "action"
        ? null
        : body?.querySelector<HTMLElement>(
            "input:not([type=hidden]):not([type=time]):not([aria-hidden=true]), textarea, [contenteditable=true]",
          );
    (field ?? panel.current)?.focus({ preventScroll: true });
  }, []);
  return (
    <div
      className="element-overlay"
      data-drawer={drawer || undefined}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panel}
        className="element-window"
        tabIndex={-1}
        data-wide={wide || undefined}
        data-size={size}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {!bare && (
        <header className="element-window-header">
          <span className="element-tile" data-tone={tone} aria-hidden="true">
            <Icon />
          </span>
          <div>
            {eyebrow && <p className="element-eyebrow">{eyebrow}</p>}
            {heading ?? (
              <>
                <h2>{title}</h2>
                <p>{help}</p>
              </>
            )}
          </div>
          <button
            type="button"
            className="element-close"
            aria-label="Close"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </header>
        )}
        {children}
        {footer && <footer className="element-window-footer">{footer}</footer>}
      </div>
    </div>
  );
}

/** "+ Add element": choose what to add. */
export function ChooserWindow({
  processTitle,
  onChoose,
  onClose,
}: {
  processTitle: string;
  onChoose: (kind: (typeof ELEMENT_TYPES)[number]["kind"]) => void;
  onClose: () => void;
}) {
  return (
    <ElementWindow
      tone="settings"
      icon={Plus}
      title="Add to this map"
      help={`What do you want to add to ${processTitle}?`}
      onClose={onClose}
    >
      <div className="element-chooser">
        {ADDABLE_TYPES.filter((t) => t.kind !== "sticky").map(
          ({ kind, tone, icon: Icon, title, help }) => (
            <button
              key={kind}
              type="button"
              className="element-choice"
              onClick={() => onChoose(kind)}
            >
              <span
                className="element-tile"
                data-tone={tone}
                aria-hidden="true"
              >
                <Icon />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{help}</small>
              </span>
            </button>
          ),
        )}
      </div>
    </ElementWindow>
  );
}

/** A labelled field, with an optional "Optional" note on the right. */
export function WindowField({
  label,
  optional,
  hint,
  children,
}: {
  label: string;
  optional?: boolean;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="window-field">
      <div className="window-field-label">
        <span>{label}</span>
        {optional && <small>Optional</small>}
      </div>
      {children}
      {hint && <p className="window-field-hint">{hint}</p>}
    </div>
  );
}

/** A row of mutually exclusive options, like "First state / In between". */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: [T, ReactNode][];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="window-segmented" role="radiogroup" aria-label={label}>
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** A plain sentence that reads back what was chosen. */
export function ReadBack({
  tone,
  children,
}: {
  tone: ElementTone;
  children: ReactNode;
}) {
  return (
    <p className="window-readback" data-tone={tone}>
      {children}
    </p>
  );
}
