// View pages for building blocks (Paper: "Building blocks · view pages
// family"): Department, Object, Property, Link and Action share one frame:
// a title and one plain line, a row of facts, sections in fixed lanes, and a
// rail with Used in and The file.
import type { ReactNode } from "react";
import {
  ArrowRight,
  ChevronRight,
  KeyRound,
  Workflow,
  Zap,
} from "lucide-react";
import brain from "@/lib/brain";
import { referenceText } from "@/lib/entity-references.mjs";
import { EditorButton } from "../editor/DefinitionEditor";
import { EntityLink } from "../references/EntityLink";
import { AutomationScore } from "../processes/StepStatus";
import { processSteps } from "../processes/automation.mjs";
import "./views.css";
import { FilledTick } from "../magic/Gaps";
import { Tick } from "../magic/Tick";

type Doc = Record<string, unknown> & { source?: string; status?: string };
type EditKind = "object" | "property" | "relationship" | "action";

/** A record's front matter and file, from the compiled folder. */
function docAt(source?: string): Doc {
  const docs = (brain as unknown as { documents?: Doc[] }).documents ?? [];
  return docs.find((d) => d.source === source) ?? {};
}
const text = (value: unknown) => (typeof value === "string" ? value : "");
const objectName = (id: string) =>
  brain.objects.find((o) => o.id === id)?.name ?? id;
const groupOf = (objectId: string) =>
  brain.groups.find(
    (g) => g.id === brain.objects.find((o) => o.id === objectId)?.group,
  );
const capitalise = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);
const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;
const typeName = (type: string) =>
  ({
    text: "Text",
    enum: "One of a list",
    integer: "Whole number",
    number: "Number",
    decimal: "Number",
    money: "Money",
    date: "Date",
    datetime: "Date and time",
    boolean: "Yes or no",
  })[type] ?? type.charAt(0).toUpperCase() + type.slice(1);

/** Every step (transition) on every process map, with its process. */
function allSteps() {
  return brain.processes.flatMap((p) =>
    (p.lifecycle?.containers ?? []).flatMap((c) =>
      c.transitions.map((t) => ({ process: p, container: c, step: t })),
    ),
  );
}

// ---------------------------------------------------------------- frame

type UsedIn = {
  title: string;
  detail: string;
  href: string;
  color?: string;
  icon?: ReactNode;
};

/** A labelled fact in the row under the title. */
export function Fact({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="vp-fact">
      <span>{label}</span>
      <div>{children}</div>
    </div>
  );
}

function Pill({
  children,
  tone,
}: {
  children: ReactNode;
  tone?: "warn" | "soft";
}) {
  return (
    <span className="vp-pill" data-tone={tone}>
      {children}
    </span>
  );
}

export function StateChip({ children }: { children: ReactNode }) {
  return <span className="vp-state">{children}</span>;
}

function ObjectChip({
  id,
  large,
  fact,
}: {
  id: string;
  large?: boolean;
  /** As tall as the other chips in the facts row. */
  fact?: boolean;
}) {
  return (
    <a
      className="vp-object-chip"
      data-size={large ? "lg" : fact ? "fact" : undefined}
      href={`#/business-map/objects/${encodeURIComponent(id)}`}
    >
      <i style={{ background: groupOf(id)?.color }} />
      {objectName(id)}
    </a>
  );
}

function Section({
  title,
  count,
  note,
  magic,
  children,
}: {
  title: string;
  count?: number;
  note?: string;
  /** Rolls the count and ticks a section filled in since the last look. */
  magic?: string;
  children: ReactNode;
}) {
  return (
    <section className="vp-section">
      <h2>
        {title}
        {count !== undefined && (
          <span>{magic ? <Tick id={magic} value={count} /> : count}</span>
        )}
        {magic && <FilledTick section={magic} />}
        {note && <span>{note}</span>}
      </h2>
      {children}
    </section>
  );
}

function Frame({
  title,
  titleMark,
  summary,
  facts,
  children,
  usedInTitle = "Used in",
  usedInCount,
  usedIn,
  source,
  edit,
}: {
  title: ReactNode;
  titleMark?: ReactNode;
  summary?: string;
  facts: ReactNode;
  children: ReactNode;
  usedInTitle?: string;
  usedInCount: string;
  usedIn: UsedIn[];
  source?: string;
  edit?: { kind: EditKind; id: string };
}) {
  const doc = docAt(source);
  return (
    <section className="vp-page">
      <header className="vp-title">
        <h1>
          {titleMark}
          {title}
        </h1>
        {summary && <p>{referenceText(summary)}</p>}
      </header>
      <div className="vp-facts">{facts}</div>
      <div className="vp-body">
        <div className="vp-main">{children}</div>
        <aside className="vp-rail">
          <div className="vp-used">
            <h3>
              {usedInTitle}
              <span>{usedInCount}</span>
            </h3>
            {usedIn.length ? (
              <ul>
                {usedIn.map((item) => (
                  <li key={item.href + item.title}>
                    <a href={item.href}>
                      <span
                        className="vp-used-icon"
                        style={{ color: item.color ?? "#525252" }}
                      >
                        {item.icon ?? <Workflow aria-hidden="true" />}
                      </span>
                      <span className="vp-used-text">
                        <strong>{referenceText(item.title)}</strong>
                        <small>{item.detail}</small>
                      </span>
                      <ChevronRight className="vp-chevron" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="vp-quiet">Not used on any process map yet.</p>
            )}
          </div>
          {source && (
            <div className="vp-file">
              <h3>The file</h3>
              <code>{source}</code>
              <p>Agents read this file; the page shows what it says.</p>
              <div>
                {edit && (
                  <EditorButton
                    small
                    kind={edit.kind}
                    id={edit.id}
                    label="Edit file"
                  />
                )}
                {doc.status && (
                  <span>
                    {doc.status === "draft" ? "Draft" : String(doc.status)}
                  </span>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

function NotFound({ kind }: { kind: string }) {
  return (
    <section className="vp-page">
      <header className="vp-title">
        <h1>{kind} not found</h1>
        <p>It may have been renamed or removed from the folder.</p>
      </header>
    </section>
  );
}

const processIcon = <Workflow aria-hidden="true" />;
const processHref = (id: string) => `#/processes/${encodeURIComponent(id)}`;
const groupColor = (groupId?: string | null) =>
  brain.groups.find((g) => g.id === groupId)?.color;

/** A person's chip if the text names someone; otherwise a plain pill. */
function PersonOrText({ value }: { value: unknown }) {
  const name = text(value);
  if (!name) return <Pill tone="soft">Not set</Pill>;
  const person = brain.people.find(
    (p) => p.id === name || p.title.toLowerCase() === name.toLowerCase(),
  );
  return person ? (
    <EntityLink kind="person" id={person.id} />
  ) : (
    <Pill>{name}</Pill>
  );
}

// ------------------------------------------------------------ department

export function DepartmentView({ id }: { id: string }) {
  const group = brain.groups.find((g) => g.id === id);
  if (!group) return <NotFound kind="Area" />;
  const source = `processes/departments/${id}.md`;
  const doc = docAt(source);
  const processes = brain.processes.filter(
    (p) => p.group === id && p.process_role !== "company-root",
  );
  const objects = brain.objects.filter((o) => o.group === id);
  const people = brain.people.filter((p) => p.group === id);
  const agents = brain.agents.filter((a) => a.group === id);
  const tools = [...new Set(processes.flatMap((p) => p.tools ?? []))];
  const lead = text(doc.owner) || processes[0]?.owner;
  const map = brain.processes.find((p) => p.process_role === "company-root");
  return (
    <Frame
      title={group.name}
      titleMark={
        <i className="vp-dept-dot" style={{ background: group.color }} />
      }
      summary={text(doc.summary)}
      source={docAt(source).source ? source : undefined}
      usedInTitle="On the map"
      usedInCount={plural(map ? 1 : 0, "map")}
      usedIn={[
        ...(map
          ? [
              {
                title: map.title,
                detail: "Company map",
                href: "#/processes",
                color: group.color,
              },
            ]
          : []),
        ...agents.map((a) => ({
          title: a.title,
          detail: "Agent in this area",
          href: `#/processes/agents?agent=${encodeURIComponent(a.id)}`,
          color: "#6d4cc2",
        })),
      ]}
      facts={
        <>
          <Fact label="Lead">
            <PersonOrText value={lead} />
          </Fact>
          <Fact label="People">
            <Pill tone="soft">
              {plural(people.length, "person", "people")}
              {agents.length ? ` · ${plural(agents.length, "agent")}` : ""}
            </Pill>
          </Fact>
          <Fact label="Tools">
            <span className="vp-chips">
              {tools.length ? (
                tools
                  .slice(0, 4)
                  .map((t) => (
                    <EntityLink key={t} kind="tool" id={t} size="sm" />
                  ))
              ) : (
                <Pill tone="soft">None yet</Pill>
              )}
            </span>
          </Fact>
          <AutomationScore
            steps={processes.flatMap((p) => processSteps(p.lifecycle))}
          />
        </>
      }
    >
      <Section title="Processes" count={processes.length}>
        {processes.length ? (
          <div className="vp-list">
            <div className="vp-list-head">
              <span className="vp-col-wide">Process</span>
              <span className="vp-col">Owner</span>
              <span className="vp-col-fill">Automation</span>
            </div>
            {processes.map((p) => (
              <a key={p.id} className="vp-row" href={processHref(p.id)}>
                <span className="vp-col-wide vp-with-icon">
                  <span className="vp-tile" style={{ color: group.color }}>
                    {processIcon}
                  </span>
                  <span className="vp-two-line">
                    <strong>{referenceText(p.title)}</strong>
                    <small>{referenceText(p.summary)}</small>
                  </span>
                </span>
                <span className="vp-col">
                  {brain.people.find((x) => x.id === p.owner)?.title ??
                    p.owner ??
                    "—"}
                </span>
                <span className="vp-col-fill">
                  <AutomationScore steps={processSteps(p.lifecycle)} />
                </span>
                <ChevronRight className="vp-chevron" aria-hidden="true" />
              </a>
            ))}
          </div>
        ) : (
          <p className="vp-quiet">No processes in this area yet.</p>
        )}
      </Section>
      <Section title="Objects" count={objects.length}>
        <div className="vp-tiles">
          {objects.map((o) => {
            const links = brain.relationships.filter(
              (r) => r.from === o.id || r.to === o.id,
            ).length;
            const actions = brain.actions.filter(
              (a) => a.object === o.id,
            ).length;
            return (
              <a
                key={o.id}
                className="vp-tile-card"
                href={`#/business-map/objects/${o.id}`}
              >
                <span className="vp-object-tile" style={{ color: group.color }}>
                  <i />
                </span>
                <span className="vp-two-line">
                  <strong>{o.name}</strong>
                  <small>
                    {[
                      plural(o.properties.length, "property", "properties"),
                      links && plural(links, "link"),
                      actions && plural(actions, "action"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
              </a>
            );
          })}
        </div>
      </Section>
    </Frame>
  );
}

// ---------------------------------------------------------------- object

/** The property that holds an object's stages (statuses), if any. */
function stageProperty(objectId: string) {
  const object = brain.objects.find((o) => o.id === objectId);
  const followed = brain.processes
    .flatMap((p) => p.lifecycle?.containers ?? [])
    .find((c) => c.object === objectId && c.state_property)?.state_property;
  return (
    object?.properties.find((p) => p.id === followed) ??
    object?.properties.find((p) => p.type === "enum" && p.options?.length)
  );
}

function objectUsedIn(objectId: string): UsedIn[] {
  return brain.processes
    .filter((p) => p.process_role !== "company-root")
    .flatMap((p) => {
      const follows = (p.lifecycle?.containers ?? []).some(
        (c) => c.object === objectId,
      );
      const uses =
        p.object === objectId ||
        (p.related_objects ?? []).includes(objectId) ||
        [...(p.sipoc?.inputs ?? []), ...(p.sipoc?.outputs ?? [])].some(
          (card) => (card as { object?: string | null }).object === objectId,
        );
      if (!follows && !uses) return [];
      const steps = processSteps(p.lifecycle).length;
      return [
        {
          title: p.title,
          detail: follows
            ? `Follows its status${steps ? ` · ${plural(steps, "step")}` : ""}`
            : "Uses it",
          href: processHref(p.id),
          color: groupColor(p.group),
        },
      ];
    });
}

export function ObjectView({ id }: { id: string }) {
  const object = brain.objects.find((o) => o.id === id);
  if (!object) return <NotFound kind="Object" />;
  const doc = docAt(object.source);
  const key = object.properties.find((p) => p.primaryKey);
  const stages = stageProperty(id);
  const source = brain.intelligence?.sources.find((s) => s.object === id);
  const links = brain.relationships.filter((r) => r.from === id || r.to === id);
  const actions = brain.actions.filter((a) => a.object === id);
  const usedIn = objectUsedIn(id);
  return (
    <Frame
      title={object.name}
      summary={[object.description, text(doc.identity)]
        .filter(Boolean)
        .join(" ")}
      source={object.source}
      edit={{ kind: "object", id }}
      usedInCount={plural(usedIn.length, "process", "processes")}
      usedIn={usedIn}
      facts={
        <>
          <Fact label="Area">
            {object.group ? (
              <EntityLink kind="department" id={object.group} />
            ) : (
              <Pill tone="soft">None</Pill>
            )}
          </Fact>
          <Fact label="Owner">
            <PersonOrText value={doc.business_owner ?? doc.owner} />
            <FilledTick section={`object:${id}:owner`} />
          </Fact>
          <Fact label="Identified by">
            <Pill>
              <KeyRound aria-hidden="true" />
              {key?.name ?? "Not set"}
            </Pill>
          </Fact>
          <Fact label="Records live in">
            {source?.primary?.tool ? (
              <EntityLink kind="tool" id={source.primary.tool} />
            ) : (
              <Pill tone="warn">Not known yet</Pill>
            )}
          </Fact>
          {!!stages?.options?.length && (
            <Fact label="Statuses">
              <span className="vp-chips">
                {stages.options.map((o) => (
                  <StateChip key={o}>{o}</StateChip>
                ))}
              </span>
            </Fact>
          )}
        </>
      }
    >
      <Section
        title="Properties"
        count={object.properties.length}
        magic={`object:${id}:properties`}
      >
        <div className="vp-list">
          <div className="vp-list-head">
            <span className="vp-col-wide">Property</span>
            <span className="vp-col">Type</span>
            <span className="vp-col-fill">Rules</span>
          </div>
          {object.properties.map((p) => (
            <a
              key={p.id}
              className="vp-row"
              href={`#/business-map/properties/${encodeURIComponent(p.definitionId ?? `${id}.${p.id}`)}`}
            >
              <strong className="vp-col-wide">{p.name}</strong>
              <span className="vp-col">
                {p.type === "enum" && p.options?.length
                  ? `One of ${p.options.length}`
                  : typeName(p.type)}
              </span>
              <span className="vp-col-fill vp-chips">
                {p.primaryKey && <Pill tone="soft">Identifies it</Pill>}
                {p.id === stages?.id && <StateChip>Its stages</StateChip>}
                {p.required && <Pill tone="soft">Required</Pill>}
              </span>
              <ChevronRight className="vp-chevron" aria-hidden="true" />
            </a>
          ))}
        </div>
      </Section>
      <Section
        title="Links"
        count={links.length}
        magic={`object:${id}:connections`}
      >
        {links.length ? (
          <div className="vp-list">
            {links.map((l) => (
              <a
                key={l.id}
                className="vp-row"
                href={`#/business-map/link-types/${l.id}`}
              >
                <span className="vp-sentence vp-col-fill">
                  <ObjectChip id={l.from} />
                  <strong>{l.label}</strong>
                  <ObjectChip id={l.to} />
                </span>
                <span className="vp-col-note">{howMany(l)}</span>
                <ChevronRight className="vp-chevron" aria-hidden="true" />
              </a>
            ))}
          </div>
        ) : (
          <p className="vp-quiet">Not linked to other objects yet.</p>
        )}
      </Section>
      <Section
        title="Actions"
        count={actions.length}
        magic={`object:${id}:actions`}
      >
        {actions.length ? (
          <div className="vp-list">
            {actions.map((a) => (
              <a
                key={a.id}
                className="vp-row"
                href={`#/business-map/actions/${a.id}`}
              >
                <span className="vp-col-wide vp-with-icon">
                  <span className="vp-action-tile">
                    <ArrowRight aria-hidden="true" />
                  </span>
                  <span className="vp-two-line">
                    <strong>{a.name}</strong>
                    <small>{a.description}</small>
                  </span>
                </span>
                <span className="vp-col-fill">
                  <Moves action={a} />
                </span>
                <ChevronRight className="vp-chevron" aria-hidden="true" />
              </a>
            ))}
          </div>
        ) : (
          <p className="vp-quiet">No actions change it yet.</p>
        )}
      </Section>
    </Frame>
  );
}

type Action = (typeof brain.actions)[number];
type Link = (typeof brain.relationships)[number];

function Moves({ action }: { action: Action }) {
  const from = action.preconditions[0]?.equals;
  const to = action.effects[0]?.set;
  if (!from && !to) return null;
  return (
    <span className="vp-moves">
      {from && <StateChip>{String(from)}</StateChip>}
      {from && to && <ArrowRight aria-hidden="true" />}
      {to && <StateChip>{String(to)}</StateChip>}
    </span>
  );
}

function howMany(link: Link) {
  const from = objectName(link.from).toLowerCase();
  const to = objectName(link.to).toLowerCase();
  return (
    {
      "one-to-one": `One ${from} per ${to}`,
      "many-to-one": `Many ${from}s, one ${to}`,
      "one-to-many": `One ${from}, many ${to}s`,
      "many-to-many": `Many ${from}s, many ${to}s`,
    }[link.cardinality] ?? link.cardinality
  );
}

// -------------------------------------------------------------- property

export function PropertyView({ id }: { id: string }) {
  const property = brain.properties.find((p) => p.id === id);
  if (!property) return <NotFound kind="Property" />;
  const doc = docAt(property.source);
  const use = property.usedBy[0];
  const field = use
    ? brain.objects
        .find((o) => o.id === use.object)
        ?.properties.find((p) => p.id === use.property)
    : undefined;
  const options = field?.options ?? [];
  const keptIn = text(doc.source_mapping);
  const confirmed = keptIn && !/^proposed/i.test(keptIn);
  // Which action, or automated step, sets each value.
  const setters = (value: string) => {
    const actions = brain.actions.filter(
      (a) =>
        a.object === use?.object &&
        a.effects.some((e) => e.property === use?.property && e.set === value),
    );
    const automated = allSteps().filter(
      ({ container, step }) =>
        container.object === use?.object &&
        container.state_property === use?.property &&
        step.to === value &&
        step.trigger === "automatic" &&
        !actions.some((a) => a.id === step.action),
    );
    return { actions, automated };
  };
  const initial = allSteps().length
    ? brain.processes
        .flatMap((p) => p.lifecycle?.containers ?? [])
        .find(
          (c) => c.object === use?.object && c.state_property === use?.property,
        )
        ?.states.find((s) => s.initial)?.value
    : undefined;
  const followers = brain.processes.filter((p) =>
    (p.lifecycle?.containers ?? []).some(
      (c) => c.object === use?.object && c.state_property === use?.property,
    ),
  );
  return (
    <Frame
      title={property.name}
      titleMark={undefined}
      summary={property.description}
      source={property.source}
      edit={property.shared ? { kind: "property", id } : undefined}
      usedInCount={plural(followers.length, "process", "processes")}
      usedIn={followers.map((p) => ({
        title: p.title,
        detail: "Its map follows this",
        href: processHref(p.id),
        color: groupColor(p.group),
      }))}
      facts={
        <>
          <Fact label="Belongs to">
            <span className="vp-chips">
              {property.usedBy.map((u) => (
                <ObjectChip key={u.object} id={u.object} fact />
              ))}
            </span>
          </Fact>
          <Fact label="Type">
            <Pill>{typeName(property.type)}</Pill>
          </Fact>
          <Fact label="Required">
            <Pill>{use?.required ? "Yes" : "No"}</Pill>
          </Fact>
          {use?.primaryKey && (
            <Fact label="Identifies it">
              <Pill>
                <KeyRound aria-hidden="true" />
                Yes
              </Pill>
            </Fact>
          )}
          <Fact label="Kept in">
            {confirmed ? (
              <Pill>{keptIn}</Pill>
            ) : (
              <Pill tone="warn">Not confirmed yet</Pill>
            )}
          </Fact>
        </>
      }
    >
      {options.length > 0 && (
        <Section title="Allowed values" count={options.length}>
          <div className="vp-list">
            <div className="vp-list-head">
              <span className="vp-col">Value</span>
              <span className="vp-col-fill">Set by</span>
            </div>
            {options.map((value) => {
              const { actions, automated } = setters(value);
              return (
                <div key={value} className="vp-row vp-row-static">
                  <span className="vp-col">
                    <StateChip>{value}</StateChip>
                  </span>
                  <span className="vp-col-fill vp-chips">
                    {actions.map((a) => (
                      <a
                        key={a.id}
                        className="vp-inline-link"
                        href={`#/business-map/actions/${a.id}`}
                      >
                        <span className="vp-action-tile vp-small">
                          <ArrowRight aria-hidden="true" />
                        </span>
                        {a.name}
                      </a>
                    ))}
                    {automated.map(({ step }) => (
                      <span key={step.id} className="vp-inline-link">
                        <span className="vp-automation-tile vp-small">
                          <Zap aria-hidden="true" />
                        </span>
                        {referenceText(step.title)}
                        <small>· automated</small>
                      </span>
                    ))}
                    {!actions.length && !automated.length && (
                      <small className="vp-quiet">
                        {value === initial
                          ? "Where it starts"
                          : "No action sets it yet"}
                      </small>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </Section>
      )}
      <Section title="Where it's kept">
        {confirmed ? (
          <p className="vp-text">{keptIn}</p>
        ) : (
          <p className="vp-callout">
            {capitalise(keptIn.replace(/^proposed:\s*/i, "")) ||
              "Where this is kept hasn't been said yet."}{" "}
            Add it on the Sources page so agents know where to read it.
          </p>
        )}
      </Section>
    </Frame>
  );
}

// ------------------------------------------------------------------ link

export function LinkView({ id }: { id: string }) {
  const link = brain.relationships.find((r) => r.id === id);
  if (!link) return <NotFound kind="Link" />;
  const many = (side: "from" | "to") =>
    link.cardinality.split("-to-")[side === "from" ? 0 : 1] === "many";
  const fieldName = (objectId: string, field?: string) =>
    brain.objects
      .find((o) => o.id === objectId)
      ?.properties.find((p) => p.id === field)?.name ?? field;
  const backing = link.backing as
    | {
        object?: string;
        property?: string;
        target_object?: string;
        target_property?: string;
      }
    | undefined;
  const usedIn = brain.processes
    .filter((p) => p.process_role !== "company-root")
    .filter((p) => {
      const objects = new Set([
        p.object,
        ...(p.related_objects ?? []),
        ...(p.lifecycle?.containers ?? []).map((c) => c.object),
      ]);
      return objects.has(link.from) && objects.has(link.to);
    })
    .map((p) => ({
      title: p.title,
      detail: `Uses ${objectName(link.from)} and ${objectName(link.to)}`,
      href: processHref(p.id),
      color: groupColor(p.group),
    }));
  const sideNote = (objectId: string) => {
    const group = groupOf(objectId)?.name;
    const holds =
      backing?.object === objectId
        ? `holds ${fieldName(objectId, backing.property)}`
        : backing?.target_object === objectId
          ? `identified by ${fieldName(objectId, backing.target_property)}`
          : "";
    return [group, holds].filter(Boolean).join(" · ");
  };
  return (
    <Frame
      title={
        <span className="vp-sentence vp-sentence-lg">
          <ObjectChip id={link.from} large />
          <strong>{link.label}</strong>
          <ObjectChip id={link.to} large />
        </span>
      }
      summary={link.description}
      source={link.source}
      edit={{ kind: "relationship", id }}
      usedInCount={plural(usedIn.length, "process", "processes")}
      usedIn={usedIn}
      facts={
        <>
          <Fact label="How many">
            <Pill>{howMany(link)}</Pill>
          </Fact>
          {backing?.property && (
            <Fact label="Matched by">
              <Pill>
                <KeyRound aria-hidden="true" />
                {fieldName(backing.object ?? link.from, backing.property)} on
                each {objectName(backing.object ?? link.from).toLowerCase()}
              </Pill>
            </Fact>
          )}
        </>
      }
    >
      <Section title="Both ways">
        <div className="vp-list">
          <div className="vp-row vp-row-static">
            <span className="vp-sentence">
              Each <ObjectChip id={link.from} /> <strong>{link.label}</strong>{" "}
              {many("to") ? "many" : "one"} <ObjectChip id={link.to} />
            </span>
          </div>
          <div className="vp-row vp-row-static">
            <span className="vp-sentence">
              Each <ObjectChip id={link.to} /> <strong>has</strong>{" "}
              {many("from") ? "many" : "one"} <ObjectChip id={link.from} />
            </span>
          </div>
        </div>
      </Section>
      <Section title="The two sides">
        <div className="vp-tiles vp-sides">
          {[link.from, link.to].map((objectId, i) => (
            <div className="vp-side" key={objectId + i}>
              {i === 1 && (
                <span className="vp-side-arrow" aria-hidden="true">
                  <ArrowRight />
                </span>
              )}
              <a
                className="vp-tile-card"
                href={`#/business-map/objects/${objectId}`}
              >
                <span
                  className="vp-object-tile"
                  style={{ color: groupOf(objectId)?.color }}
                >
                  <i />
                </span>
                <span className="vp-two-line">
                  <strong>{objectName(objectId)}</strong>
                  <small>{sideNote(objectId)}</small>
                </span>
              </a>
            </div>
          ))}
        </div>
      </Section>
    </Frame>
  );
}

// ---------------------------------------------------------------- action

export function ActionView({ id }: { id: string }) {
  const action = brain.actions.find((a) => a.id === id);
  if (!action) return <NotFound kind="Action" />;
  const doc = docAt(action.source);
  const object = brain.objects.find((o) => o.id === action.object);
  const property = (field: string) =>
    object?.properties.find((p) => p.id === field)?.name ?? field;
  const steps = allSteps().filter(({ step }) => step.action === id);
  const usedIn = steps.flatMap(({ process, step }) => {
    const agent = brain.agents.find((a) => a.id === step.agent)?.title;
    const person = brain.people.find((p) => p.id === step.by)?.title;
    const level =
      step.automation === "assisted"
        ? "AI-assisted"
        : step.trigger === "automatic" || step.automation === "automated"
          ? "Automated"
          : "Manual";
    return [
      {
        title: `${referenceText(process.title)} › ${referenceText(step.title)}`,
        detail: [level, agent ?? person].filter(Boolean).join(" · "),
        href: processHref(process.id),
        color: groupColor(process.group),
      },
    ];
  });
  const checks = (action.checks ?? []) as string[];
  const parameters = (action.parameters ?? []) as {
    id?: string;
    name?: string;
    title?: string;
  }[];
  return (
    <Frame
      title={action.name}
      summary={action.description}
      source={action.source}
      edit={{ kind: "action", id }}
      usedInCount={plural(usedIn.length, "step")}
      usedIn={usedIn}
      facts={
        <>
          <Fact label="Changes">
            <ObjectChip id={action.object} fact />
          </Fact>
          {(action.preconditions.length > 0 || action.effects.length > 0) && (
            <Fact label="Moves it from">
              <Moves action={action} />
            </Fact>
          )}
          <Fact label="Owner">
            <PersonOrText value={doc.business_owner} />
          </Fact>
          {text(doc.permission) && (
            <Fact label="Who can do it">
              <Pill>{text(doc.permission)}</Pill>
            </Fact>
          )}
          <Fact label="Checked by a person">
            {action.review === "human" ? (
              <Pill tone="warn">Yes, before it's done</Pill>
            ) : (
              <Pill>No</Pill>
            )}
          </Fact>
        </>
      }
    >
      <Section title="Before and after">
        <div className="vp-before-after">
          <div className="vp-ba-card">
            <span>Before</span>
            {action.preconditions.length ? (
              action.preconditions.map((p, i) => (
                <p key={i}>
                  {property(p.property)} is{" "}
                  <StateChip>{String(p.equals)}</StateChip>
                </p>
              ))
            ) : (
              <p className="vp-quiet">Any time</p>
            )}
          </div>
          <span className="vp-ba-arrow" aria-hidden="true">
            <ArrowRight />
          </span>
          <div className="vp-ba-card">
            <span>After</span>
            {action.effects.length ? (
              action.effects.map((e, i) => (
                <p key={i}>
                  {property(e.property)} becomes{" "}
                  <StateChip>{String(e.set)}</StateChip>
                </p>
              ))
            ) : (
              <p className="vp-quiet">Nothing changes on the record</p>
            )}
          </div>
        </div>
      </Section>
      <Section title="Checks" note="What a person confirms first">
        <ul className="vp-bullets">
          {checks.length ? (
            checks.map((check) => (
              <li key={check}>
                <i aria-hidden="true" />
                {check}
              </li>
            ))
          ) : (
            <li className="vp-quiet">No checks yet.</li>
          )}
        </ul>
      </Section>
      <Section title="Inputs" note={parameters.length ? undefined : "None"}>
        {parameters.length ? (
          <ul className="vp-bullets">
            {parameters.map((p, i) => (
              <li key={p.id ?? i}>
                <i aria-hidden="true" />
                {p.title ?? p.name ?? p.id}
              </li>
            ))}
          </ul>
        ) : (
          <p className="vp-quiet">
            Nothing extra is needed to do it. Add an input if a person has to
            enter something, like a reason.
          </p>
        )}
      </Section>
    </Frame>
  );
}
