// Shared parts of the Building blocks pages (Paper board ⑭): one header,
// one toolbar with a department filter, small items with a coloured tile,
// and the object chip used on every list.
import { createElement, type CSSProperties, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import { logoSlug, ToolLogo } from "@/lib/tool-logo";
import { groups, objects } from "../objects/map-model";
import { objectIcon } from "../objects/ObjectCard";
import "./blocks.css";

export function BlocksHeader({
  title,
  count,
  description,
  children,
}: {
  title: string;
  count: ReactNode;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="blocks-header">
      <div>
        <h1>
          {title}
          <span className="blocks-count">{count}</span>
        </h1>
        <p>{description}</p>
      </div>
      {children && <div className="blocks-header-actions">{children}</div>}
    </header>
  );
}

export function BlocksToolbar({
  label,
  query,
  onQuery,
  department,
  onDepartment,
  options,
  optionsLabel = "Area",
}: {
  label: string;
  query: string;
  onQuery: (query: string) => void;
  department?: string;
  onDepartment?: (department: string) => void;
  /** Choices for the filter. Defaults to the departments. */
  options?: { id: string; name: string; color?: string }[];
  optionsLabel?: string;
}) {
  const choices = options ?? groups;
  return (
    <div className="blocks-toolbar">
      <label className="blocks-search">
        <Search aria-hidden="true" />
        <input
          type="search"
          aria-label={label}
          placeholder={label}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
      </label>
      {onDepartment && choices.length > 1 && (
        <div
          className="blocks-filter"
          role="radiogroup"
          aria-label={optionsLabel}
        >
          {[{ id: "", name: "All", color: "" }, ...choices].map((g) => (
            <button
              key={g.id || "all"}
              type="button"
              role="radio"
              aria-checked={(department ?? "") === g.id}
              onClick={() => onDepartment(g.id)}
            >
              {g.color && (
                <span
                  className="blocks-dot"
                  style={{ background: g.color }}
                  aria-hidden="true"
                />
              )}
              {g.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const departmentOf = (objectId: string) =>
  groups.find((g) => g.id === objects.find((o) => o.id === objectId)?.group);

export const objectName = (id: string) =>
  objects.find((o) => o.id === id)?.name ?? id;

/** An object as a small chip: its department's dot and its name. */
export function ObjectChip({ id }: { id: string }) {
  const department = departmentOf(id);
  return (
    <a
      className="blocks-chip"
      href={`#/business-map/objects/${id}/overview`}
      onClick={(e) => e.stopPropagation()}
    >
      <span
        className="blocks-dot"
        style={{ background: department?.color ?? "#a3a3a3" }}
        aria-hidden="true"
      />
      {objectName(id)}
    </a>
  );
}

/** A small item: a tile in the department's colours, a name and one line. */
export function BlockItem({
  href,
  icon,
  color,
  tint,
  title,
  meta,
  chevron,
}: {
  href: string;
  icon: ReactNode;
  color?: string;
  tint?: string;
  title: string;
  meta: string;
  chevron?: boolean;
}) {
  return (
    <a
      className="blocks-item"
      href={href}
      style={{ "--tile-color": color, "--tile-tint": tint } as CSSProperties}
    >
      <span className="blocks-tile" aria-hidden="true">
        {icon}
      </span>
      <span className="blocks-item-text">
        <strong>{title}</strong>
        <small>{meta}</small>
      </span>
      {chevron && (
        <ChevronRight className="blocks-chevron" aria-hidden="true" />
      )}
    </a>
  );
}

export function ObjectTileIcon({ id }: { id: string }) {
  return createElement(objectIcon(id));
}

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** A department as a small tag in its own colours. */
export function DepartmentTag({ id }: { id?: string | null }) {
  const department = groups.find((g) => g.id === id);
  if (!department)
    return <span className="blocks-tag">{id ? id : "Company-wide"}</span>;
  return (
    <span
      className="blocks-tag"
      style={
        {
          "--tag-color": department.color,
          "--tag-tint": department.tint,
        } as CSSProperties
      }
    >
      <span className="blocks-dot" aria-hidden="true" />
      {department.name}
    </span>
  );
}

/** A workflow as a chip, with how many of its steps use the item. */
export function WorkflowChip({
  id,
  title,
  steps,
}: {
  id: string;
  title: string;
  steps: number;
}) {
  return (
    <a
      className="blocks-chip blocks-chip-workflow"
      href={`#/processes/${id}`}
      onClick={(e) => e.stopPropagation()}
    >
      {title}
      {steps > 0 && <span>· {plural(steps, "step")}</span>}
    </a>
  );
}

/** A tool as its logo and name, e.g. where an object's records live. */
export function ToolMark({
  tool,
  name,
  detail,
}: {
  tool: string;
  name: string;
  detail?: string;
}) {
  return (
    <span className="blocks-tool">
      <ToolLogo
        slug={logoSlug(name)}
        size={16}
        fallback={<span className="blocks-tool-fallback">{name.charAt(0)}</span>}
      />
      <span className="blocks-tool-name" data-tool={tool}>
        {name}
        {detail && <span> · {detail}</span>}
      </span>
    </span>
  );
}

/** The chevron that opens and closes a group on a Building blocks list. */
export function GroupToggle({
  open,
  onToggle,
  label,
}: {
  open: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      className="blocks-toggle"
      aria-expanded={open}
      aria-label={`${open ? "Close" : "Open"} ${label}`}
      onClick={onToggle}
    >
      <ChevronDown data-open={open || undefined} aria-hidden="true" />
    </button>
  );
}
