// A dropdown in Workmap's style, built on shadcn's Select. It takes a plain
// list of options, each with an optional icon or avatar and a quieter detail,
// and reads and writes "" for "none" like a native <select>.
import type { ReactNode } from "react";
import { cn } from "cn";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type Choice = {
  value: string;
  label: string;
  /** Quieter text after the label, for example a person's role. */
  detail?: string;
  /** An icon or avatar before the label. */
  icon?: ReactNode;
  disabled?: boolean;
};

// Base UI's Select can't hold "" as a value, so "none" travels as this.
const NONE = "__none__";

function ChoiceLabel({
  choice,
  detail = true,
}: {
  choice: Choice;
  detail?: boolean;
}) {
  return (
    <span className="choice-label">
      {choice.icon && <span className="choice-icon">{choice.icon}</span>}
      <span className="choice-text">{choice.label}</span>
      {detail && choice.detail && (
        <span className="choice-detail">{choice.detail}</span>
      )}
    </span>
  );
}

export function ChoiceSelect({
  value,
  onChange,
  options,
  label,
  placeholder = "Choose…",
  disabled,
  size = "default",
  className,
}: {
  value: string | null | undefined;
  onChange: (value: string) => void;
  options: Choice[];
  /** The accessible name, when there's no visible label tied to it. */
  label: string;
  placeholder?: string;
  disabled?: boolean;
  size?: "sm" | "default";
  className?: string;
}) {
  const current = options.find((o) => o.value === (value ?? ""));
  return (
    <Select
      value={current ? current.value || NONE : null}
      onValueChange={(next) =>
        onChange(next === NONE || next == null ? "" : String(next))
      }
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={label}
        data-size={size}
        className={cn("choice-trigger", className)}
      >
        <SelectValue placeholder={placeholder}>
          {() =>
            current ? (
              <ChoiceLabel choice={current} detail={false} />
            ) : (
              <span className="choice-placeholder">{placeholder}</span>
            )
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        className="choice-content"
        alignItemWithTrigger={false}
        align="start"
      >
        {options.map((option) => (
          <SelectItem
            key={option.value || NONE}
            value={option.value || NONE}
            disabled={option.disabled}
            className="choice-item"
          >
            <ChoiceLabel choice={option} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A small round avatar with a person's initials. */
export function InitialsAvatar({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/);
  const initials = (
    parts.length > 1 ? parts[0][0] + parts.at(-1)![0] : name.slice(0, 1)
  ).toUpperCase();
  return <span className="choice-avatar">{initials}</span>;
}
