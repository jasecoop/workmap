// Building blocks → Properties: each object is its own container, with the
// properties it keeps listed inside (Paper board ⑦). A row opens the
// property's edit modal; "Add property" opens a new one on that object.
import { useState, type CSSProperties } from "react";
import { ArrowRight, KeyRound, Plus } from "lucide-react";
import brain from "../../lib/brain.ts";
import { groups, objects } from "../objects/map-model";
import { WorkspaceNote } from "../workspace/WorkspaceNote";
import { openPropertyDialog } from "../editor/BlockDialogs";
import {
  BlocksHeader,
  BlocksToolbar,
  ObjectTileIcon,
  ToolMark,
  plural,
} from "./Blocks";
import { keyFirst, linkTarget, recordsOf, typeLabel } from "./block-data";
import "./blocks-cards.css";

export function PropertiesList() {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const q = query.trim().toLowerCase();
  const total = objects.reduce((n, o) => n + o.properties.length, 0);
  const ordered = groups.flatMap((g) =>
    objects.filter((o) => o.group === g.id),
  );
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
    .filter((g) => !q || g.properties.length);
  return (
    <section className="blocks-page bb-canvas" aria-label="Properties">
      <BlocksHeader
        title="Properties"
        count={total}
        description="What each object keeps. Every property lives inside its object, with its type and the field it maps to in the tool."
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
          <strong>
            {objects.length ? "No properties match" : "No properties yet"}
          </strong>
          {objects.length
            ? "Try a different search or area."
            : "Add an object first, then the properties it keeps."}
        </div>
      ) : (
        <div className="bp-columns">
          {shown.map(({ object, properties }) => {
            const group = groups.find((g) => g.id === object.group);
            const records = recordsOf(object.id);
            return (
              <section
                key={object.id}
                className="bp-object"
                aria-labelledby={`props-${object.id}`}
                style={
                  {
                    "--area-color": group?.color,
                    "--area-tint": group?.tint,
                  } as CSSProperties
                }
              >
                <header className="bp-head">
                  <span className="bb-tile" aria-hidden="true">
                    <ObjectTileIcon id={object.id} />
                  </span>
                  <span className="bp-title">
                    <h2 id={`props-${object.id}`}>
                      <a href={`#/business-map/objects/${object.id}/overview`}>
                        {object.name}
                      </a>
                    </h2>
                    <span className="bp-meta">
                      <span className="bb-area-dot" aria-hidden="true" />
                      {[
                        group?.name,
                        plural(
                          object.properties.length,
                          "property",
                          "properties",
                        ),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {records && (
                    <span className="bb-tool-chip">
                      <ToolMark tool={records.tool} name={records.name} />
                    </span>
                  )}
                </header>
                {!!properties.length && (
                  <div className="bp-row bp-labels" aria-hidden="true">
                    <span className="bb-slot" />
                    <span>Property</span>
                    <span>Type</span>
                    <span>
                      {records ? `In ${records.name}` : "In the tool"}
                    </span>
                  </div>
                )}
                {properties.map((p) => {
                  const target = linkTarget(object.id, p.id);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      className="bp-row"
                      data-key={p.primaryKey || undefined}
                      onClick={() =>
                        openPropertyDialog({ object: object.id, id: p.id })
                      }
                    >
                      <span className="bb-slot">
                        {p.primaryKey && (
                          <KeyRound aria-label="Identifies each record" />
                        )}
                      </span>
                      <span className="bp-name">{p.name}</span>
                      <span
                        className="bp-type"
                        data-link={target ? "" : undefined}
                      >
                        {target && <ArrowRight aria-hidden="true" />}
                        {target ? target.name : typeLabel(p)}
                      </span>
                      {p.toolField ? (
                        <span className="bt-mono">{p.toolField}</span>
                      ) : (
                        <span className="bt-muted">
                          {records ? "Not mapped" : "—"}
                        </span>
                      )}
                    </button>
                  );
                })}
                {!properties.length && (
                  <p className="bp-empty">
                    {object.name} has no properties yet.
                  </p>
                )}
                <button
                  type="button"
                  className="bp-add"
                  onClick={() => openPropertyDialog({ object: object.id })}
                >
                  <Plus aria-hidden="true" />
                  Add property
                </button>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
