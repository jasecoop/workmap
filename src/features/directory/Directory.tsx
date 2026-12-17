import { referenceText } from "../../lib/entity-references.mjs";
import { ReferenceText } from "../references/ReferenceText";
import { useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Box,
  ExternalLink,
  FileText,
  Mail,
  Users,
  Workflow,
  Wrench,
} from "lucide-react";
import brain from "../../lib/brain";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { EditorButton, openDefinitionEditor } from "../editor/DefinitionEditor";
import {
  mentionedPeople,
  mentionedTools,
  Suggestions,
} from "../magic/Suggestions";
import {
  BlocksHeader,
  BlocksToolbar,
  DepartmentTag,
  plural,
} from "../catalogue/Blocks";
import { ResourceList, usedFirst, type ResourceRow } from "./ResourceList";
import { DefinitionText, Source } from "../catalogue/DefinitionContent";
import {
  groups,
  people,
  tools as allTools,
  processUses,
  personUses,
  toolObjects,
  toolUses,
  type Tool,
  type Person,
} from "./directory-data";
import "../catalogue/catalogue.css";
import "./directory.css";
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
const descriptions = {
  tools: "The apps your business runs on, and the workflows that use them.",
  skills: "Know-how written down, so people and agents do a task the same way.",
  assets: "Documents, templates and files your workflows rely on.",
  people: "Who works here, what they do and the workflows they’re part of.",
};
const emptyText = {
  tools:
    "Add the apps your business runs on, then pick the steps that use them.",
  skills: "Write down how a task is done, so anyone can follow it.",
  assets: "Add the documents and templates your workflows rely on.",
  people: "Add the people who do the work and choose their area.",
};
const extraColumn = {
  tools: "Holds records for",
  skills: "Followed by",
  assets: "Kind",
  people: "Area",
};
// A soft tile colour per tool, so the list is easy to scan.
const tones = [
  { background: "#d1e4dc", color: "#293b36" },
  { background: "#dbe4f0", color: "#293747" },
  { background: "#efe2c5", color: "#51432a" },
  { background: "#f3dede", color: "#5c2b2b" },
  { background: "#e7e0f0", color: "#3d3150" },
  { background: "#e6e9ec", color: "#343b40" },
];
const letterTone = (id: string) => ({
  tone: "custom" as const,
  tileStyle:
    tones[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % tones.length],
});
const assetKind = (t: Tool) => {
  const where = `${t.url} ${t.source}`.toLowerCase();
  if (/spreadsheets|\.xlsx?\b|\.csv\b|sheet/.test(where)) return "Spreadsheet";
  if (/presentation|slides|\.pptx?\b|\.key\b/.test(where)) return "Slides";
  if (/\.pdf\b/.test(where)) return "PDF";
  if (/template/.test(where + t.title.toLowerCase())) return "Template";
  if (/document|docs\.|\.docx?\b|\.md\b/.test(where)) return "Document";
  return t.url ? "Link" : "File";
};
function toolExtra(kind: string, t: Tool) {
  if (kind === "assets") return assetKind(t);
  if (kind === "skills") {
    const by = brain.agents.filter((a) => a.tools.includes(t.id));
    return by.length ? by.map((a) => a.title).join(", ") : "—";
  }
  const objects = toolObjects(t.id).length;
  return objects ? plural(objects, "object") : "—";
}
export function Directory({
  kind,
  id,
}: {
  kind: "tools" | "skills" | "assets" | "people";
  id?: string;
}) {
  const resourceType =
    kind === "skills" ? "skill" : kind === "assets" ? "asset" : "tool";
  const label =
    kind === "skills" ? "Skill" : kind === "assets" ? "Asset" : "Tool";
  const tools = allTools.filter(
    (t) => (t.resourceType ?? "tool") === resourceType,
  );
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isTools = kind !== "people",
    definitionKind = isTools ? "tool" : "person",
    Icon = isTools ? Wrench : Users;
  const q = query.trim().toLowerCase();
  const matches = (text: string) => !q || text.toLowerCase().includes(q);
  const selected: Tool | Person | undefined = isTools
    ? tools.find((t) => t.id === id)
    : people.find((p) => p.id === id);
  const person = selected && !isTools ? (selected as Person) : null,
    tool = selected && isTools ? (selected as Tool) : null;
  const personGroup = person ? groups.find((g) => g.id === person.group) : null;
  const close = () => {
    window.location.hash = `/${kind}`;
  };
  const items = isTools ? tools : people;
  const rows: ResourceRow[] = isTools
    ? tools.map((t) => {
        const uses = toolUses(t.id);
        return {
          id: t.id,
          href: `#/${kind}/${t.id}`,
          ...(kind === "tools"
            ? { tile: t.title.trim()[0]?.toUpperCase(), ...letterTone(t.id) }
            : { tile: kind === "skills" ? <BookOpen /> : <FileText /> }),
          title: t.title,
          meta: t.summary,
          uses,
          extra: toolExtra(kind, t),
        };
      })
    : people.map((p) => {
        const g = groups.find((x) => x.id === p.group);
        return {
          id: p.id,
          href: `#/people/${p.id}`,
          tile: initials(referenceText(p.title)),
          tone: "custom",
          tileStyle: {
            background: g?.tint ?? "#f5f5f5",
            color: g?.color ?? "#525252",
          },
          title: <ReferenceText text={p.title} links={false} />,
          meta: p.role || p.summary,
          uses: personUses(p.id),
          extra: <DepartmentTag id={p.group} />,
        };
      });
  const shown = usedFirst(
    rows.filter((row) => {
      const item = items.find((i) => i.id === row.id)!;
      const text = `${referenceText(item.title)} ${item.summary} ${
        "role" in item ? item.role : ""
      } ${row.uses.map((u) => u.title).join(" ")}`;
      if (!matches(text)) return false;
      if (!filter) return true;
      if (!isTools) return (item as Person).group === filter;
      return filter === "used" ? row.uses.length > 0 : !row.uses.length;
    }),
  );
  const noun = isTools ? label.toLowerCase() : "person";
  const article = /^[aeiou]/.test(noun) ? "an" : "a";
  const title = isTools ? `${label}s` : "People";
  const add = () =>
    openDefinitionEditor({
      kind: definitionKind,
      ...(isTools && { resourceType }),
    });
  return (
    <section className="blocks-page" aria-label={title}>
      <BlocksHeader
        title={title}
        count={items.length}
        description={descriptions[kind]}
      >
        <EditorButton
          kind={definitionKind}
          resourceType={isTools ? resourceType : undefined}
          label={isTools ? undefined : "Add person"}
        />
      </BlocksHeader>
      <BlocksToolbar
        label={`Find ${article} ${noun}`}
        query={query}
        onQuery={setQuery}
        department={filter}
        onDepartment={setFilter}
        {...(isTools && {
          options: [
            { id: "used", name: "In a workflow" },
            { id: "unused", name: "Not used yet" },
          ],
          optionsLabel: "Show",
        })}
      />
      {!items.length ? (
        <div className="blocks-empty">
          <strong>No {title.toLowerCase()} yet</strong>
          {emptyText[kind]}
          <br />
          <button type="button" onClick={add}>
            Add your first {noun}
          </button>
          <Suggestions
            items={
              kind === "people"
                ? mentionedPeople()
                : kind === "tools"
                  ? mentionedTools()
                  : []
            }
            noun={noun}
            onAdd={add}
          />
        </div>
      ) : !shown.length ? (
        <div className="blocks-empty">
          <strong>No {title.toLowerCase()} match</strong>
          Try a different search or filter.
          <br />
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("");
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <ResourceList
          label={title}
          columns={[
            isTools ? label : "Person",
            isTools ? "Used in workflows" : "Does steps in",
            extraColumn[kind],
          ]}
          rows={shown}
          addLabel={q || filter ? undefined : `Add ${article} ${noun}`}
          onAdd={add}
        />
      )}
      <Sheet
        open={!!id}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <SheetContent className="definition-sheet" initialFocus={headingRef}>
          <SheetHeader>
            <p className="definition-eyebrow">
              {isTools ? label : (personGroup?.name ?? "Person")}
            </p>
            <SheetTitle ref={headingRef} tabIndex={-1}>
              {selected?.title ?? `${isTools ? label : "Person"} not found`}
            </SheetTitle>
            <SheetDescription>
              {selected?.summary ??
                "This definition is not in the current Markdown workspace."}
            </SheetDescription>
          </SheetHeader>
          {selected ? (
            <div className="definition-details">
              <div className="directory-detail-toolbar">
                <EditorButton kind={definitionKind} id={selected.id} small />
                <span className="catalogue-badge">{selected.status}</span>
              </div>
              {tool?.url && (
                <a
                  className="directory-external"
                  href={tool.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open tool <ExternalLink size={13} />
                </a>
              )}
              {person && (
                <dl className="person-details">
                  <div>
                    <dt>Area</dt>
                    <dd>
                      <Box size={13} />
                      {personGroup?.name}
                    </dd>
                  </div>
                  {person.role && (
                    <div>
                      <dt>Role</dt>
                      <dd>{person.role}</dd>
                    </div>
                  )}
                  {person.email && (
                    <div>
                      <dt>Email</dt>
                      <dd>
                        <a href={`mailto:${person.email}`}>
                          <Mail size={13} />
                          {person.email}
                        </a>
                      </dd>
                    </div>
                  )}
                </dl>
              )}
              <DefinitionText body={selected.body} />
              {tool && (
                <section className="directory-usage">
                  <h3>Used in processes</h3>
                  {processUses(tool.id).length ? (
                    processUses(tool.id).map((p) => (
                      <a key={p.id} href={`#/processes/${p.id}/sipoc`}>
                        <Workflow size={15} />
                        <span>
                          <ReferenceText text={p.title} links={false} />
                          <small>{p.summary}</small>
                        </span>
                        <ArrowRight size={14} />
                      </a>
                    ))
                  ) : (
                    <p>
                      No processes linked. Edit this tool to choose where it is
                      used.
                    </p>
                  )}
                </section>
              )}
              <Source path={selected.source} />
            </div>
          ) : (
            <div className="definition-details">
              <Icon size={24} />
              <a href={`#/${kind}`}>Back to {kind}</a>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}
