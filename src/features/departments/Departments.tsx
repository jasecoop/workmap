import { useState } from "react";
import { Users, Workflow } from "lucide-react";
import brain from "../../lib/brain";
import { referenceText } from "../../lib/entity-references.mjs";
import {
  BlockItem,
  BlocksHeader,
  BlocksToolbar,
  plural,
} from "../catalogue/Blocks";

export function Departments() {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const departments = brain.groups.filter((g) =>
    g.name.toLowerCase().includes(q),
  );
  const processes = brain.processes.filter(
    (p) => p.process_role !== "company-root",
  );
  const unassigned = processes.filter((p) => !p.group);
  return (
    <section className="blocks-page" aria-label="Departments">
      <BlocksHeader
        title="Departments"
        count={brain.groups.length}
        description="The teams responsible for your company’s work. Each one owns its objects and workflows."
      />
      <BlocksToolbar
        label="Find a department"
        query={query}
        onQuery={setQuery}
      />
      {departments.length ? (
        <div className="blocks-items" data-wide="">
          {departments.map((department) => {
            const objects = brain.objects.filter(
              (o) => o.group === department.id,
            ).length;
            const workflows = processes.filter(
              (p) => p.group === department.id,
            ).length;
            const people = brain.people.filter(
              (p) => p.group === department.id,
            ).length;
            const meta = [
              plural(objects, "object"),
              workflows ? plural(workflows, "workflow") : "no workflows yet",
              people && plural(people, "person", "people"),
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <BlockItem
                key={department.id}
                href={`#/business-map/objects?department=${encodeURIComponent(department.id)}`}
                icon={<Users />}
                color={department.color}
                tint={department.tint}
                title={department.name}
                meta={meta}
                chevron
              />
            );
          })}
        </div>
      ) : (
        <div className="blocks-empty">
          <strong>
            {brain.groups.length
              ? "No departments match"
              : "No departments yet"}
          </strong>
          {brain.groups.length
            ? "Try a different search."
            : "Add the teams that do your company’s work."}
        </div>
      )}
      {!q &&
        unassigned.map((p) => (
          <div className="blocks-note" key={p.id}>
            <span className="blocks-row-tile" aria-hidden="true">
              <Workflow />
            </span>
            <span>
              <b>{referenceText(p.title)}</b> doesn’t belong to a department
              yet.
            </span>
            <a href={`#/processes/${p.id}/edit`}>Choose a department</a>
          </div>
        ))}
    </section>
  );
}
