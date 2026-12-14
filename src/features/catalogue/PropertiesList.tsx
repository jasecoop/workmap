// Building blocks → Properties: every property, grouped under the object that
// keeps it (Paper board ③). Each object heading opens and closes its rows;
// a row opens the property's edit modal.
import { useState, type CSSProperties } from "react";
import { ArrowRight, ChevronRight, KeyRound, Plus } from "lucide-react";
import brain from "../../lib/brain.ts";
import { groups, objects } from "../objects/map-model";
import { WorkspaceNote } from "../workspace/WorkspaceNote";
import { openPropertyDialog } from "../editor/BlockDialogs";
import {
  BlocksHeader,
  BlocksToolbar,
  GroupToggle,
  ObjectTileIcon,
  ToolMark,
} from "./Blocks";
import { keyFirst, linkTarget, recordsOf, typeLabel } from "./block-data";
import "./blocks-overview.css";

const columns = "minmax(200px, 1fr) 130px 260px 170px 16px";

export function PropertiesList() {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  // The first object starts open so the page shows what a property is.
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    objects[0] ? { [objects[0].id]: true } : {},
  );
  const q = query.trim().toLowerCase();
  const total = objects.reduce((n, o) => n + o.properties.length, 0);
  const ordered = groups.flatMap((g) => objects.filter((o) => o.group === g.id));
  const shown = ordered
    .filter((o) => !department || o.group === department)
    .map((o) => ({
      object: o,
      properties: keyFirst(o.properties).filter(
        (p) =>
          !q ||
          `${p.name} ${p.description} ${o.name}`.toLowerCase().includes(q),
      ),
    }))
    .filter((g) => g.properties.length || (!q && !g.object.properties.length));
  return (
    <section className="blocks-page" aria-label="Properties">
      <BlocksHeader
        title="Properties"
        count={total}
        description="What each object keeps. A property has a type, optional rules, and the field it maps to in the tool."
      >
        <WorkspaceNote text={brain.presentation?.notice} />
        <button
          type="button"
          className="bb-primary"
          onClick={() => openPropertyDialog()}
        >
          <Plus aria-hidden="true" />
          New property
        </button>
      </BlocksHeader>
      <BlocksToolbar
        label="Search properties"
        query={query}
        onQuery={setQuery}
        department={department}
        onDepartment={setDepartment}
        optionsLabel="Area"
      />
      {!shown.length ? (
        <div className="blocks-empty">
          <strong>{total ? "No properties match" : "No properties yet"}</strong>
          {total
            ? "Try a different search or area."
            : "Add an object first, then the properties it keeps."}
        </div>
      ) : (
        <div className="bt-table bt-scroll">
          <div className="bt-inner">
            <div
              className="bt-head"
              style={{ gridTemplateColumns: columns, paddingLeft: 66 }}
              aria-hidden="true"
            >
              <span>Property</span>
              <span>Type</span>
              <span>Rules</span>
              <span>In the tool</span>
              <span />
            </div>
            {shown.map(({ object, properties }) => {
              const group = groups.find((g) => g.id === object.group);
              const records = recordsOf(object.id);
              const isOpen = !!q || !!open[object.id];
              return (
                <section
                  key={object.id}
                  className="bt-group"
                  data-open={isOpen || undefined}
                  aria-labelledby={`props-${object.id}`}
                  style={{ "--area-color": group?.color } as CSSProperties}
                >
                  <header className="bt-group-head">
                    <GroupToggle
                      open={isOpen}
                      label={object.name}
                      onToggle={() =>
                        setOpen((o) => ({ ...o, [object.id]: !isOpen }))
                      }
                    />
                    <span
                      className="bt-group-icon"
                      style={{ color: group?.color }}
                      aria-hidden="true"
                    >
                      <ObjectTileIcon id={object.id} />
                    </span>
                    <h2 id={`props-${object.id}`}>
                      <a href={`#/business-map/objects/${object.id}/overview`}>
                        {object.name}
                      </a>
                    </h2>
                    <span className="bt-group-meta">
                      {[group?.name, object.properties.length]
                        .filter((v) => v !== undefined)
                        .join(" · ")}
                    </span>
                    {records && (
                      <ToolMark
                        tool={records.tool}
                        name={records.name}
                        detail={records.reads}
                      />
                    )}
                  </header>
                  {isOpen &&
                    properties.map((p) => {
                      const target = linkTarget(object.id, p.id);
                      const rules = [
                        p.primaryKey && "Identifies it",
                        p.required && "Required",
                        p.shared && "Shared",
                      ].filter(Boolean) as string[];
                      return (
                        <button
                          type="button"
                          key={p.id}
                          className="bt-row"
                          style={{
                            gridTemplateColumns: columns,
                            paddingLeft: 40,
                          }}
                          onClick={() =>
                            openPropertyDialog({ object: object.id, id: p.id })
                          }
                        >
                          <span className="bt-cell-main" style={{ gap: 10 }}>
                            <span className="bb-slot">
                              {p.primaryKey && (
                                <KeyRound aria-label="Identifies each record" />
                              )}
                            </span>
                            <span
                              className="bt-text"
                              style={{ fontWeight: p.primaryKey ? 500 : 400 }}
                            >
                              <span
                                style={{
                                  fontSize: 14,
                                  color: p.primaryKey ? "#0a0a0a" : "#262626",
                                }}
                              >
                                {p.name}
                              </span>
                            </span>
                          </span>
                          <span className="bt-link">
                            {target && <ArrowRight aria-hidden="true" />}
                            {target ? target.name : typeLabel(p)}
                          </span>
                          <span className="bt-chips">
                            {rules.map((r) => (
                              <span key={r} className="bt-chip">
                                {r}
                              </span>
                            ))}
                          </span>
                          {p.toolField ? (
                            <span className="bt-mono">{p.toolField}</span>
                          ) : (
                            <span className="bt-muted">
                              {records ? "Not mapped" : "—"}
                            </span>
                          )}
                          <ChevronRight
                            className="bt-chevron"
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  {isOpen && !properties.length && (
                    <div
                      className="bt-row bt-muted"
                      style={{ paddingLeft: 66, display: "flex" }}
                    >
                      {object.name} has no properties yet.
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
