// Building blocks → Overview: each area holds the objects it looks after, and
// each object lists the properties it keeps (Paper board ①).
import { useState, type CSSProperties } from "react";
import { ArrowRight, ChevronDown, KeyRound, Plus } from "lucide-react";
import brain from "../../lib/brain.ts";
import { groups, objects, type MapObject } from "../objects/map-model";
import { WorkspaceNote } from "../workspace/WorkspaceNote";
import { openObjectDialog } from "../editor/BlockDialogs";
import { BlocksHeader, ObjectTileIcon, ToolMark, plural } from "./Blocks";
import {
  keyFirst,
  linkTarget,
  recordsOf,
  typeLabel,
} from "./block-data";
import "./blocks-overview.css";

/** How many properties a card shows before it fades out. */
const SHOWN = 5;

const summaryOf = (id: string) =>
  (brain.documents as { id: string; kind: string; summary?: string }[]).find(
    (d) => d.kind === "group" && d.id === id,
  )?.summary ?? "";

function ObjectCard({ object, color }: { object: MapObject; color: string }) {
  const [all, setAll] = useState(false);
  const records = recordsOf(object.id);
  const properties = keyFirst(object.properties);
  const more = properties.length > SHOWN;
  const shown = all || !more ? properties : properties.slice(0, SHOWN + 1);
  return (
    <article className="bb-card">
      <a
        className="bb-card-head"
        href={`#/business-map/objects/${object.id}/overview`}
      >
        <span className="bb-card-title">
          <span className="bb-card-icon" style={{ color }} aria-hidden="true">
            <ObjectTileIcon id={object.id} />
          </span>
          <strong>{object.name}</strong>
          {records && <ToolMark tool={records.tool} name={records.name} />}
        </span>
        {object.description && <small>{object.description}</small>}
      </a>
      <ul
        className="bb-props"
        data-faded={more && !all ? "true" : undefined}
        aria-label={`${object.name} properties`}
      >
        {shown.map((p, i) => {
          const target = linkTarget(object.id, p.id);
          return (
            <li
              key={p.id}
              data-key={p.primaryKey || undefined}
              aria-hidden={more && !all && i === SHOWN ? "true" : undefined}
            >
              <span className="bb-slot">
                {p.primaryKey && (
                  <KeyRound aria-label="Identifies each record" />
                )}
              </span>
              <span className="bb-prop-name">{p.name}</span>
              <span className="bb-prop-type">
                {target && <ArrowRight aria-hidden="true" />}
                {target ? target.name : typeLabel(p)}
              </span>
            </li>
          );
        })}
        {!properties.length && <li className="bb-none">No properties yet</li>}
      </ul>
      {more && (
        <button
          type="button"
          className="bb-show-all"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all
            ? "Show fewer"
            : `Show all ${plural(properties.length, "property", "properties")}`}
          <ChevronDown data-open={all || undefined} aria-hidden="true" />
        </button>
      )}
    </article>
  );
}

export function BlocksOverview() {
  const properties = objects.reduce((n, o) => n + o.properties.length, 0);
  const processes = brain.processes.filter(
    (p) => p.process_role !== "company-root",
  );
  return (
    <section className="blocks-page" aria-label="Building blocks">
      <BlocksHeader
        title="Building blocks"
        count=""
        description="Everything your work maps are made of. Each area holds the objects it looks after, and each object lists the properties it keeps."
      >
        <WorkspaceNote text={brain.presentation?.notice} />
      </BlocksHeader>
      <div className="bb-toolbar">
        <span>
          {[
            plural(groups.length, "area"),
            plural(objects.length, "object"),
            plural(properties, "property", "properties"),
          ].join(" · ")}
        </span>
        <button
          type="button"
          className="bb-primary"
          onClick={() => openObjectDialog()}
        >
          <Plus aria-hidden="true" />
          New object
        </button>
      </div>
      {!objects.length && (
        <div className="blocks-empty">
          <strong>No objects yet</strong>
          Add the first thing your business keeps track of with New object.
        </div>
      )}
      {groups.map((group) => {
        const members = objects.filter((o) => o.group === group.id);
        const workflows = processes.filter((p) => p.group === group.id).length;
        const summary = summaryOf(group.id);
        return (
          <section
            key={group.id}
            className="bb-area"
            aria-labelledby={`area-${group.id}`}
            style={{ "--area-color": group.color } as CSSProperties}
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
                {workflows ? ` · ${plural(workflows, "process", "processes")}` : ""}
              </span>
            </header>
            <div className="bb-cards">
              {members.map((object) => (
                <ObjectCard key={object.id} object={object} color={group.color} />
              ))}
              {members.length % 3 !== 0 && (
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
