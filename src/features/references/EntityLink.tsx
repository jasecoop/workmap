import { ArrowUpRight, Plus, X } from "lucide-react";
import brain from "@/lib/brain";
import { ToolLogo, logoSlug } from "@/lib/tool-logo";
import "./entity-link.css";

export type EntityKind = "department" | "person" | "tool" | "object";

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

// Where each kind of item lives in the app.
export function entityHref(kind: EntityKind, id: string) {
  return kind === "department"
    ? `#/business-map/departments/${encodeURIComponent(id)}`
    : kind === "person"
      ? `#/people/${encodeURIComponent(id)}`
      : kind === "tool"
        ? `#/tools/${encodeURIComponent(id)}`
        : `#/business-map/objects/${encodeURIComponent(id)}`;
}

export function entityName(kind: EntityKind, id: string) {
  return kind === "department"
    ? (brain.groups.find((g) => g.id === id)?.name ?? id)
    : kind === "person"
      ? (brain.people.find((p) => p.id === id)?.title ?? id)
      : kind === "tool"
        ? (brain.tools.find((t) => t.id === id)?.title ?? id)
        : (brain.objects.find((o) => o.id === id)?.name ?? id);
}

/** A clickable reference to a department, person, tool or object. When it is
 * editable, hovering shows a remove button. Without an `id` it shows plain
 * text, for names that aren't records yet (such as a free-text owner). */
export function EntityLink({
  kind,
  id,
  label,
  size = "md",
  onRemove,
}: {
  kind: EntityKind;
  id?: string | null;
  label?: string;
  size?: "md" | "sm";
  onRemove?: () => void;
}) {
  const name = label ?? (id ? entityName(kind, id) : "");
  const color =
    kind === "department" && id
      ? brain.groups.find((g) => g.id === id)?.color
      : undefined;
  const mark =
    kind === "department" ? (
      <span className="entity-link-mark entity-link-dot" aria-hidden="true">
        <span style={color ? { background: color } : undefined} />
      </span>
    ) : kind === "person" ? (
      <span
        className="entity-link-mark entity-link-initials"
        aria-hidden="true"
      >
        {initials(name)}
      </span>
    ) : kind === "tool" ? (
      <span className="entity-link-mark" aria-hidden="true">
        <ToolLogo
          slug={logoSlug(name)}
          size={size === "sm" ? 14 : 16}
          fallback={<span className="entity-link-letter">{name[0]}</span>}
        />
      </span>
    ) : (
      <span
        className="entity-link-mark entity-link-object"
        aria-hidden="true"
      />
    );
  const content = (
    <>
      {mark}
      <span className="entity-link-name">{name}</span>
      {/* A removable link keeps this slot even without an arrow, so the X
          that replaces the arrow on hover never changes the width. */}
      {(id || onRemove) && (
        <ArrowUpRight
          className="entity-link-arrow"
          aria-hidden="true"
          data-empty={id ? undefined : true}
        />
      )}
    </>
  );
  return (
    <span
      className={`entity-link entity-link-${size}`}
      data-kind={kind}
      data-removable={onRemove ? true : undefined}
    >
      {id ? (
        <a href={entityHref(kind, id)} className="entity-link-main">
          {content}
        </a>
      ) : (
        <span className="entity-link-main">{content}</span>
      )}
      {onRemove && (
        <button
          type="button"
          className="entity-link-remove"
          aria-label={`Remove ${name}`}
          onClick={onRemove}
        >
          <X aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

/** The empty state: a dashed "+ Choose …" button. */
export function EntityChoose({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="entity-link-choose" onClick={onClick}>
      <Plus aria-hidden="true" />
      {label}
    </button>
  );
}
