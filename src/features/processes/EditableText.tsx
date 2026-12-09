import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";

/** Text that reads normally and turns into an input when clicked. */
export function EditableText({
  value,
  onChange,
  placeholder,
  label,
  multiline,
  className = "",
  autoEdit = false,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  multiline?: boolean;
  className?: string;
  autoEdit?: boolean;
}) {
  const [editing, setEditing] = useState(autoEdit && !value);
  const [text, setText] = useState(value);
  const field = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  useEffect(() => {
    if (editing) field.current?.focus();
  }, [editing]);
  if (editing) {
    const commit = () => {
      onChange(text);
      setEditing(false);
    };
    const props = {
      ref: field,
      value: text,
      "aria-label": label,
      placeholder,
      className: `pd-editable-input ${className}`,
      onChange: (e: { target: { value: string } }) => setText(e.target.value),
      onBlur: commit,
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "Escape") {
          setText(value);
          setEditing(false);
        }
        if (e.key === "Enter" && (!multiline || e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          commit();
        }
      },
    };
    return multiline ? (
      <textarea rows={3} {...props} />
    ) : (
      // Hug the text; `size` is the fallback where field-sizing isn't supported.
      <input size={Math.max((text || placeholder).length + 1, 8)} {...props} />
    );
  }
  return (
    <button
      type="button"
      className={`pd-editable ${className}`}
      data-empty={!value || undefined}
      aria-label={`Edit ${label.toLowerCase()}`}
      onClick={() => {
        setText(value);
        setEditing(true);
      }}
    >
      <span>{value || placeholder}</span>
      <Pencil className="pd-editable-pencil" aria-hidden="true" />
    </button>
  );
}
