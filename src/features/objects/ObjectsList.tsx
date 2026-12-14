// Building blocks → Objects: every object in a table, grouped under its area
// (Paper board ②). Each area heading opens and closes its rows.
import brain from "../../lib/brain.ts";
import { useState, type CSSProperties } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { groups, objects } from "./map-model";
import { WorkspaceNote } from "../workspace/WorkspaceNote";
import { openObjectDialog } from "../editor/BlockDialogs";
import {
  BlocksHeader,
  BlocksToolbar,
  GroupToggle,
  ObjectTileIcon,
  ToolMark,
  plural,
} from "../catalogue/Blocks";
import { processesUsing, recordsOf } from "../catalogue/block-data";
import "../catalogue/blocks-overview.css";

const columns = "minmax(240px, 1fr) 170px 100px 120px 16px";

const initialDepartment = () =>
  new URLSearchParams(window.location.hash.split("?")[1]).get("department") ??
  "";

export function ObjectsList() {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState(initialDepartment);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const q = query.trim().toLowerCase();
  const shown = objects.filter(
    (o) =>
      (!department || o.group === department) &&
      (!q || `${o.name} ${o.description}`.toLowerCase().includes(q)),
  );
  const shownGroups = groups.filter((g) => shown.some((o) => o.group === g.id));
  return (
    <section className="blocks-page" aria-label="Objects">
      <BlocksHeader
        title="Objects"
        count={objects.length}
        description="The things your processes work on. Each object belongs to one area, and its records live in one tool."
      >
        <WorkspaceNote text={brain.presentation?.notice} />
        <button
          type="button"
          className="bb-primary"
          onClick={() => openObjectDialog({ group: department || undefined })}
        >
          <Plus aria-hidden="true" />
          New object
        </button>
      </BlocksHeader>
      <BlocksToolbar
        label="Search objects"
        query={query}
        onQuery={setQuery}
        department={department}
        onDepartment={setDepartment}
        optionsLabel="Area"
      />
      {!objects.length && (
        <div className="blocks-empty">
          <strong>No objects yet</strong>
          Add the first thing your business keeps track of with New object.
        </div>
      )}
      {!!objects.length && !shown.length && (
        <div className="blocks-empty">
          <strong>No objects match</strong>
          Try a different search or area.
          <br />
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setDepartment("");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      {!!shown.length && (
        <div className="bt-table bt-scroll">
          <div className="bt-inner">
            <div
              className="bt-head"
              style={{ gridTemplateColumns: columns }}
              aria-hidden="true"
            >
              <span>Object</span>
              <span>Records live in</span>
              <span>Properties</span>
              <span>Used in</span>
              <span />
            </div>
            {shownGroups.map((group) => {
              const members = shown.filter((o) => o.group === group.id);
              // A search opens every area so matches are never hidden.
              const open = !!q || !closed[group.id];
              return (
                <section
                  key={group.id}
                  className="bt-group"
                  data-open={open || undefined}
                  aria-labelledby={`objects-${group.id}`}
                  style={{ "--area-color": group.color } as CSSProperties}
                >
                  <header className="bt-group-head">
                    <GroupToggle
                      open={open}
                      label={group.name}
                      onToggle={() =>
                        setClosed((c) => ({ ...c, [group.id]: open }))
                      }
                    />
                    <span
                      className="bt-dot"
                      style={{ background: group.color }}
                      aria-hidden="true"
                    />
                    <h2 id={`objects-${group.id}`}>
                      <a
                        href={`#/business-map/departments/${encodeURIComponent(group.id)}`}
                      >
                        {group.name}
                      </a>
                    </h2>
                    <span className="bt-group-meta">{members.length}</span>
                  </header>
                  {open &&
                    members.map((object) => {
                      const records = recordsOf(object.id);
                      const used = processesUsing(object.id);
                      return (
                        <a
                          key={object.id}
                          className="bt-row"
                          style={{ gridTemplateColumns: columns, minHeight: 60 }}
                          href={`#/business-map/objects/${object.id}/overview`}
                        >
                          <span className="bt-cell-main">
                            <span
                              className="bt-object-icon"
                              style={{ color: group.color }}
                              aria-hidden="true"
                            >
                              <ObjectTileIcon id={object.id} />
                            </span>
                            <span className="bt-text">
                              <strong>{object.name}</strong>
                              {object.description && (
                                <small>{object.description}</small>
                              )}
                            </span>
                          </span>
                          <span>
                            {records ? (
                              <ToolMark tool={records.tool} name={records.name} />
                            ) : (
                              <span className="bt-muted">Not set</span>
                            )}
                          </span>
                          <span>{object.properties.length}</span>
                          <span className={used ? undefined : "bt-muted"}>
                            {used ? plural(used, "process", "processes") : "None yet"}
                          </span>
                          <ChevronRight className="bt-chevron" aria-hidden="true" />
                        </a>
                      );
                    })}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
