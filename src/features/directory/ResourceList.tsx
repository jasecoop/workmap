// One full-width list for tools, skills, assets, agents and people
// (Paper board 17): name, the workflows whose steps use it, one extra column.
import type { ReactNode } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { WorkflowChip } from "../catalogue/Blocks";
import type { WorkflowUse } from "./directory-data";

export type ResourceRow = {
  id: string;
  href: string;
  tile: ReactNode;
  tone?: "neutral" | "automation" | "custom";
  tileStyle?: { background: string; color: string };
  title: ReactNode;
  meta?: ReactNode;
  uses: WorkflowUse[];
  extra: ReactNode;
  off?: boolean;
};

/** Used rows first, then the rest; each keeps its order. */
export const usedFirst = <T extends { uses: WorkflowUse[] }>(rows: T[]) => [
  ...rows.filter((r) => r.uses.length),
  ...rows.filter((r) => !r.uses.length),
];

export function ResourceList({
  label,
  columns,
  rows,
  addLabel,
  onAdd,
}: {
  label: string;
  columns: [string, string, string];
  rows: ResourceRow[];
  addLabel?: string;
  onAdd?: () => void;
}) {
  return (
    <div className="blocks-list" data-kind="resources" aria-label={label}>
      <div className="blocks-list-scroll">
        <div className="blocks-row blocks-list-head" aria-hidden="true">
          <span />
          <span>{columns[0]}</span>
          <span>{columns[1]}</span>
          <span>{columns[2]}</span>
          <span />
        </div>
        {rows.map((row) => (
          <div
            key={row.id}
            className="blocks-row"
            role="link"
            tabIndex={0}
            data-off={row.off || undefined}
            onClick={() => (window.location.hash = row.href.slice(1))}
            onKeyDown={(e) => {
              if (e.key === "Enter") window.location.hash = row.href.slice(1);
            }}
          >
            <span
              className="blocks-row-tile"
              data-tone={row.tone ?? "neutral"}
              style={row.tileStyle}
              aria-hidden="true"
            >
              {row.tile}
            </span>
            <span className="blocks-row-name">
              <strong>{row.title}</strong>
              {row.meta && <small>{row.meta}</small>}
            </span>
            <span className="blocks-chips">
              {row.uses.length ? (
                row.uses.map((u) => <WorkflowChip key={u.id} {...u} />)
              ) : (
                <span className="blocks-unused">Not used yet</span>
              )}
            </span>
            <span className="blocks-extra">{row.extra}</span>
            <ChevronRight className="blocks-chevron" aria-hidden="true" />
          </div>
        ))}
        {onAdd && addLabel && (
          <button type="button" className="blocks-add-row" onClick={onAdd}>
            <span className="blocks-row-tile" aria-hidden="true">
              <Plus />
            </span>
            {addLabel}
          </button>
        )}
      </div>
    </div>
  );
}
