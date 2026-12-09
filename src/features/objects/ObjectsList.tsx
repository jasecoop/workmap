import brain from "../../lib/brain.ts";
import { useState } from "react";
import { Plus } from "lucide-react";
import { groups, objects } from "./map-model";
import { WorkspaceNote } from "../workspace/WorkspaceNote";
import { EditorButton, openDefinitionEditor } from "../editor/DefinitionEditor";
import {
  BlockItem,
  BlocksHeader,
  BlocksToolbar,
  ObjectTileIcon,
  plural,
} from "../catalogue/Blocks";

const initialDepartment = () =>
  new URLSearchParams(window.location.hash.split("?")[1]).get("department") ??
  "";

function objectMeta(id: string, properties: number) {
  const links = brain.relationships.filter(
    (l) => l.from === id || l.to === id,
  ).length;
  const actions = brain.actions.filter((a) => a.object === id).length;
  return [
    plural(properties, "property", "properties"),
    links && plural(links, "link"),
    actions && plural(actions, "action"),
  ]
    .filter(Boolean)
    .join(" · ");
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
  const lastGroup = shownGroups.at(-1)?.id;
  return (
    <section className="blocks-page" aria-label="Objects">
      <BlocksHeader
        title="Objects"
        count={objects.length}
        description="The things your business keeps track of, grouped by the department that owns them."
      >
        <WorkspaceNote text={brain.presentation?.notice} />
        <EditorButton kind="object" />
      </BlocksHeader>
      <BlocksToolbar
        label="Find an object"
        query={query}
        onQuery={setQuery}
        department={department}
        onDepartment={setDepartment}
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
          Try a different search or department.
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
        return (
          <section
            key={group.id}
            className="blocks-group"
            aria-labelledby={`group-${group.id}`}
          >
            <h2 className="blocks-group-heading" id={`group-${group.id}`}>
              <span
                className="blocks-dot"
                style={{ background: group.color }}
                aria-hidden="true"
              />
              <span>{group.name}</span>
              <span>{members.length}</span>
            </h2>
            <div className="blocks-items">
              {members.map((object) => (
                <BlockItem
                  key={object.id}
                  href={`#/business-map/objects/${object.id}/overview`}
                  icon={<ObjectTileIcon id={object.id} />}
                  color={group.color}
                  tint={group.tint}
                  title={object.name}
                  meta={objectMeta(object.id, object.properties.length)}
                />
              ))}
              {group.id === lastGroup && !q && (
                <button
                  type="button"
                  className="blocks-item blocks-add"
                  onClick={() => openDefinitionEditor({ kind: "object" })}
                >
                  <span className="blocks-tile" aria-hidden="true">
                    <Plus />
                  </span>
                  Add an object
                </button>
              )}
            </div>
          </section>
        );
      })}
    </section>
  );
}
