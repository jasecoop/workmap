// Building blocks → Objects, the landing page for Building blocks: every
// object as a card, grouped under its area (Paper board ⑥).
import brain from "../../lib/brain.ts";
import { useState, type CSSProperties } from "react";
import { Plus } from "lucide-react";
import { groups, objects, type MapObject } from "./map-model";
import { WorkspaceNote } from "../workspace/WorkspaceNote";
import { openObjectDialog } from "../editor/BlockDialogs";
import {
  BlocksHeader,
  BlocksToolbar,
  ObjectTileIcon,
  ToolMark,
  plural,
} from "../catalogue/Blocks";
import {
  areaSummary,
  processesUsing,
  recordsOf,
} from "../catalogue/block-data";
import "../catalogue/blocks-cards.css";

const initialDepartment = () =>
  new URLSearchParams(window.location.hash.split("?")[1]).get("department") ??
  "";

function ObjectCard({ object }: { object: MapObject }) {
  const records = recordsOf(object.id);
  const used = processesUsing(object.id);
  return (
    <a
      className="bb-card"
      href={`#/business-map/objects/${object.id}/overview`}
    >
      <span className="bb-card-top">
        <span className="bb-tile" aria-hidden="true">
          <ObjectTileIcon id={object.id} />
        </span>
        {records && (
          <span className="bb-tool-chip">
            <ToolMark tool={records.tool} name={records.name} />
          </span>
        )}
      </span>
      <span className="bb-card-text">
        <strong>{object.name}</strong>
        {object.description && <small>{object.description}</small>}
      </span>
      <span className="bb-card-foot">
        {plural(object.properties.length, "property", "properties")}
        <span aria-hidden="true">·</span>
        {used
          ? `Used in ${plural(used, "process", "processes")}`
          : "Not used yet"}
      </span>
    </a>
  );
}

export function ObjectsList() {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState(initialDepartment);
  const q = query.trim().toLowerCase();
  const shown = objects.filter(
    (o) =>
      (!department || o.group === department) &&
      (!q || `${o.name} ${o.description}`.toLowerCase().includes(q)),
  );
  const shownGroups = groups.filter((g) => shown.some((o) => o.group === g.id));
  return (
    <section className="blocks-page bb-canvas" aria-label="Objects">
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
      {shownGroups.map((group) => {
        const members = shown.filter((o) => o.group === group.id);
        const summary = areaSummary(group.id);
        return (
          <section
            key={group.id}
            className="bb-area"
            aria-labelledby={`area-${group.id}`}
            style={
              {
                "--area-color": group.color,
                "--area-tint": group.tint,
              } as CSSProperties
            }
          >
            <header className="bb-area-head">
              <span className="bb-area-dot" aria-hidden="true" />
              <h2 id={`area-${group.id}`}>
                <a
                  href={`#/business-map/departments/${encodeURIComponent(group.id)}`}
                >
                  {group.name}
                </a>
              </h2>
              {summary && <p>{summary}</p>}
              <span className="bb-area-meta">
                {plural(members.length, "object")}
              </span>
            </header>
            <div className="bb-cards">
              {members.map((object) => (
                <ObjectCard key={object.id} object={object} />
              ))}
              {!q && members.length % 3 !== 0 && (
                <button
                  type="button"
                  className="bb-add"
                  onClick={() => openObjectDialog({ group: group.id })}
                >
                  <Plus aria-hidden="true" />
                  New object in {group.name}
                </button>
              )}
            </div>
          </section>
        );
      })}
    </section>
  );
}
