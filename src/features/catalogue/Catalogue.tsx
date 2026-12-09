import { ReferenceText } from "../references/ReferenceText";
import { useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowRight,
  Calendar,
  ChevronRight,
  Link2,
  Plus,
  ShieldCheck,
  Square,
  ToggleLeft,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import brain from "../../lib/brain.ts";
import { objects } from "../objects/map-model";
import "./catalogue.css";
import { EditorButton, openDefinitionEditor } from "../editor/DefinitionEditor";
import { BlocksHeader, BlocksToolbar, ObjectChip, objectName } from "./Blocks";
import { Source, DefinitionText } from "./DefinitionContent";

type CatalogueKind = "properties" | "link-types" | "actions";
const headings = {
  properties: {
    title: "Properties",
    description:
      "The details you record about each object, like an order’s total or a return’s status.",
    search: "Find a property",
    empty: "Add the details you record about your objects.",
  },
  "link-types": {
    title: "Links",
    description: "How your objects connect. Read each one as a sentence.",
    search: "Find a link",
    empty: "Connect two objects, like Customer places Order.",
  },
  actions: {
    title: "Actions",
    description:
      "The things people do that change an object, like approving a return.",
    search: "Find an action",
    empty: "Add something people do that changes an object.",
  },
};

/** True when a workflow map uses this field as its object's status. */
const isStatus = (object: string, property: string) =>
  brain.processes.some((p) =>
    p.lifecycle?.containers.some(
      (c) => c.object === object && c.state_property === property,
    ),
  );

const optionSummary = (options: string[]) =>
  options.length > 2
    ? `${options.slice(0, 2).join(", ")} and ${options.length - 2} more`
    : options.join(" and ");

// "Order line" → "order lines"; keeps acronyms like "SKU".
const noun = (id: string, many = false) => {
  const name = objectName(id);
  const word = name === name.toUpperCase() ? name : name.toLowerCase();
  return many ? `${word}s` : word;
};
function howMany(cardinality: string, from: string, to: string) {
  const [a, b] = cardinality.split("-to-");
  if (a === "one" && b === "many")
    return `One ${noun(from)}, many ${noun(to, true)}`;
  if (a === "many" && b === "one")
    return `Many ${noun(from, true)}, one ${noun(to)} each`;
  if (a === "one" && b === "one") return `One ${noun(from)}, one ${noun(to)}`;
  if (a === "many" && b === "many")
    return `Many ${noun(from, true)}, many ${noun(to, true)}`;
  return cardinality.split("-").join(" ");
}
function matchedBy(backing: { object: string; property: string }) {
  const field =
    objects
      .find((o) => o.id === backing.object)
      ?.properties.find((p) => p.id === backing.property)?.name ??
    backing.property.replace(/_/g, " ");
  return `${field} on each ${noun(backing.object)}`;
}
function openOnKey(e: KeyboardEvent, open: () => void) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    open();
  }
}
function TypeGlyph({ type, status }: { type: string; status: boolean }) {
  if (status) return <Square />;
  if (type === "number") return <>#</>;
  if (type === "date" || type === "datetime") return <Calendar />;
  if (type === "boolean") return <ToggleLeft />;
  return <>Aa</>;
}
const typeName = (type: string) => type.charAt(0).toUpperCase() + type.slice(1);
const cardinality = (value: string) => value.split("-").join(" ");

export function Catalogue({ kind }: { kind: CatalogueKind }) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const heading = headings[kind];
  const match = (...values: string[]) =>
    values.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const inGroup = (objectId: string) =>
    !group || objects.find((o) => o.id === objectId)?.group === group;
  const properties = brain.properties.filter(
    (p) =>
      (!group || p.usedBy.some((use) => inGroup(use.object))) &&
      match(
        p.name,
        p.id,
        p.type,
        p.description,
        ...p.usedBy.flatMap((use) => [objectName(use.object), use.property]),
      ),
  );
  const links = brain.relationships.filter(
    (link) =>
      (inGroup(link.from) || inGroup(link.to)) &&
      match(
        link.label,
        link.id,
        link.description,
        objectName(link.from),
        objectName(link.to),
        link.cardinality,
      ),
  );
  const actions = brain.actions.filter(
    (action) =>
      inGroup(action.object) &&
      match(
        action.name,
        action.id,
        action.description,
        objectName(action.object),
      ),
  );
  const count =
    kind === "properties"
      ? properties.length
      : kind === "link-types"
        ? links.length
        : actions.length;
  const total =
    kind === "properties"
      ? brain.properties.length
      : kind === "link-types"
        ? brain.relationships.length
        : brain.actions.length;
  const selectedProperty =
    kind === "properties"
      ? brain.properties.find((p) => p.id === selected)
      : undefined;
  const selectedLink =
    kind === "link-types"
      ? brain.relationships.find((link) => link.id === selected)
      : undefined;
  const selectedAction =
    kind === "actions"
      ? brain.actions.find((action) => action.id === selected)
      : undefined;
  const title =
    selectedProperty?.name ?? selectedLink?.label ?? selectedAction?.name;
  const description =
    selectedProperty?.description ??
    selectedLink?.description ??
    selectedAction?.description ??
    "";

  return (
    <section className="blocks-page" aria-label={heading.title}>
      <BlocksHeader
        title={heading.title}
        count={total}
        description={heading.description}
      >
        <EditorButton
          kind={
            kind === "properties"
              ? "local-property"
              : kind === "link-types"
                ? "relationship"
                : "action"
          }
          label={
            kind === "properties"
              ? "New property"
              : kind === "link-types"
                ? "New link"
                : "New action"
          }
        />
      </BlocksHeader>
      <BlocksToolbar
        label={heading.search}
        query={query}
        onQuery={setQuery}
        department={group}
        onDepartment={setGroup}
      />
      {kind === "properties" && count > 0 && (
        <div className="blocks-list blocks-list-scroll" data-kind="properties">
          <div className="blocks-row blocks-list-head" aria-hidden="true">
            <span />
            <span>Property</span>
            <span>Kind</span>
            <span>Recorded on</span>
            <span />
          </div>
          {properties.map((p) => {
            const status = p.usedBy.some((use) =>
              isStatus(use.object, use.property),
            );
            const options = p.usedBy.flatMap(
              (use) =>
                objects
                  .find((o) => o.id === use.object)
                  ?.properties.find((prop) => prop.id === use.property)
                  ?.options ?? [],
            );
            return (
              <div
                key={p.id}
                className="blocks-row"
                role="button"
                tabIndex={0}
                onClick={() =>
                  (window.location.hash = `/business-map/properties/${encodeURIComponent(p.id)}`)
                }
                onKeyDown={(e) =>
                  openOnKey(
                    e,
                    () =>
                      (window.location.hash = `/business-map/properties/${encodeURIComponent(p.id)}`),
                  )
                }
              >
                <span
                  className="blocks-row-tile"
                  data-tone={status ? "state" : undefined}
                  aria-hidden="true"
                >
                  <TypeGlyph type={p.type} status={status} />
                </span>
                <span className="blocks-row-name">
                  <strong>{p.name}</strong>
                  <small>
                    {p.shared && p.usedBy.length > 1
                      ? `Shared by ${p.usedBy.length} objects`
                      : options.length
                        ? optionSummary(options)
                        : p.description}
                  </small>
                </span>
                <span>
                  {status
                    ? "Status"
                    : options.length
                      ? "Choice"
                      : typeName(p.type)}
                </span>
                <span className="blocks-chips">
                  {[...new Set(p.usedBy.map((use) => use.object))].map((id) => (
                    <ObjectChip key={id} id={id} />
                  ))}
                  {!p.usedBy.length && "Not used yet"}
                </span>
                <ChevronRight className="blocks-chevron" aria-hidden="true" />
              </div>
            );
          })}
        </div>
      )}
      {kind === "link-types" && count > 0 && (
        <div className="blocks-list blocks-list-scroll" data-kind="links">
          <div className="blocks-row blocks-list-head" aria-hidden="true">
            <span />
            <span>Link</span>
            <span>How many</span>
            <span>Matched by</span>
            <span />
          </div>
          {links.map((link) => (
            <div
              key={link.id}
              className="blocks-row"
              role="button"
              tabIndex={0}
              aria-label={`${objectName(link.from)} ${link.label} ${objectName(link.to)}`}
              onClick={() =>
                (window.location.hash = `/business-map/link-types/${encodeURIComponent(link.id)}`)
              }
              onKeyDown={(e) =>
                openOnKey(
                  e,
                  () =>
                    (window.location.hash = `/business-map/link-types/${encodeURIComponent(link.id)}`),
                )
              }
            >
              <span className="blocks-row-tile" aria-hidden="true">
                <Link2 />
              </span>
              <span className="blocks-sentence">
                <ObjectChip id={link.from} />
                <strong>{link.label}</strong>
                <ObjectChip id={link.to} />
              </span>
              <span>{howMany(link.cardinality, link.from, link.to)}</span>
              <span>{matchedBy(link.backing)}</span>
              <ChevronRight className="blocks-chevron" aria-hidden="true" />
            </div>
          ))}
        </div>
      )}
      {kind === "actions" && count > 0 && (
        <div className="blocks-list blocks-list-scroll" data-kind="actions">
          <div className="blocks-row blocks-list-head" aria-hidden="true">
            <span />
            <span>Action</span>
            <span>Changes</span>
            <span>Moves it from</span>
            <span />
            <span />
          </div>
          {actions.map((action) => (
            <div
              key={action.id}
              className="blocks-row"
              role="button"
              tabIndex={0}
              onClick={() =>
                (window.location.hash = `/business-map/actions/${encodeURIComponent(action.id)}`)
              }
              onKeyDown={(e) =>
                openOnKey(
                  e,
                  () =>
                    (window.location.hash = `/business-map/actions/${encodeURIComponent(action.id)}`),
                )
              }
            >
              <span
                className="blocks-row-tile"
                data-tone="action"
                aria-hidden="true"
              >
                <ArrowRight />
              </span>
              <span className="blocks-row-name">
                <strong>{action.name}</strong>
                <small>{action.description}</small>
              </span>
              <span className="blocks-chips">
                <ObjectChip id={action.object} />
              </span>
              <span className="blocks-move">
                {action.preconditions.map((p) => (
                  <span className="blocks-state" key={p.property}>
                    {String(p.equals)}
                  </span>
                ))}
                {!!action.preconditions.length && !!action.effects.length && (
                  <ArrowRight aria-label="to" />
                )}
                {action.effects.map((effect) => (
                  <span className="blocks-state" key={effect.property}>
                    {String(effect.set)}
                  </span>
                ))}
              </span>
              <span className="blocks-pill">{typeName(action.status)}</span>
              <ChevronRight className="blocks-chevron" aria-hidden="true" />
            </div>
          ))}
          {!query && !group && (
            <button
              type="button"
              className="blocks-add-row"
              onClick={() => openDefinitionEditor({ kind: "action" })}
            >
              <span className="blocks-row-tile" aria-hidden="true">
                <Plus />
              </span>
              <span>
                Add an action. Name it with a verb and the object it changes,
                like <b>Approve return</b>.
              </span>
            </button>
          )}
        </div>
      )}
      {count === 0 && (
        <div className="blocks-empty">
          <strong>
            {total
              ? `No matching ${heading.title.toLowerCase()}`
              : `No ${heading.title.toLowerCase()} yet`}
          </strong>
          {total ? "Try a different search or department." : heading.empty}
          {total > 0 && (
            <>
              <br />
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setGroup("");
                }}
              >
                Clear filters
              </button>
            </>
          )}
        </div>
      )}
      <Sheet
        open={!!title}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent className="definition-sheet" initialFocus={titleRef}>
          <SheetHeader>
            <p className="definition-eyebrow">
              {kind === "properties"
                ? "PROPERTY"
                : kind === "link-types"
                  ? "LINK TYPE"
                  : "ACTION DEFINITION"}
            </p>
            <SheetTitle ref={titleRef} tabIndex={-1}>
              {title}
            </SheetTitle>
            <SheetDescription>
              {description || "A field defined by its business object."}
            </SheetDescription>
          </SheetHeader>
          <div className="definition-details">
            {selectedProperty && (
              <EditorButton
                small
                kind={selectedProperty.shared ? "property" : "local-property"}
                id={
                  selectedProperty.shared
                    ? selectedProperty.id
                    : selectedProperty.usedBy[0]?.property
                }
                object={selectedProperty.usedBy[0]?.object}
                label="Edit property"
              />
            )}
            {selectedLink && (
              <EditorButton small kind="relationship" id={selectedLink.id} />
            )}
            {selectedAction && (
              <EditorButton small kind="action" id={selectedAction.id} />
            )}

            {selectedProperty && (
              <>
                <dl className="definition-facts">
                  <div>
                    <dt>Type</dt>
                    <dd>{typeName(selectedProperty.type)}</dd>
                  </div>
                  <div>
                    <dt>Definition</dt>
                    <dd>
                      {selectedProperty.shared
                        ? "Shared across object bindings"
                        : "Specific to one object"}
                    </dd>
                  </div>
                </dl>
                <h3>Used by</h3>
                <ul className="definition-usage">
                  {selectedProperty.usedBy.map((use) => (
                    <li key={`${use.object}.${use.property}`}>
                      <strong>{objectName(use.object)}</strong>
                      <code>{use.property}</code>
                      <span>
                        {use.required ? "Required" : "Optional"}
                        {use.primaryKey ? " · Primary key" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
                <Source path={selectedProperty.source} />
              </>
            )}
            {selectedLink && (
              <>
                <div className="definition-connection">
                  <span>{objectName(selectedLink.from)}</span>
                  <ArrowRight size={18} />
                  <span>{objectName(selectedLink.to)}</span>
                </div>
                <dl className="definition-facts">
                  <div>
                    <dt>Cardinality</dt>
                    <dd>{cardinality(selectedLink.cardinality)}</dd>
                  </div>
                  <div>
                    <dt>Backing field</dt>
                    <dd>
                      <code>
                        {selectedLink.backing.object}.
                        {selectedLink.backing.property}
                      </code>
                    </dd>
                  </div>
                  <div>
                    <dt>References</dt>
                    <dd>
                      <code>
                        {selectedLink.backing.target_object}.
                        {selectedLink.backing.target_property}
                      </code>
                    </dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{typeName(selectedLink.status)}</dd>
                  </div>
                </dl>
                <DefinitionText body={selectedLink.body} />
                <Source path={selectedLink.source} />
              </>
            )}
            {selectedAction && (
              <>
                <p className="catalogue-note">
                  <ShieldCheck size={16} />
                  Definition only. No execution service is connected.
                </p>
                <dl className="definition-facts">
                  <div>
                    <dt>Affected object</dt>
                    <dd>{objectName(selectedAction.object)}</dd>
                  </div>
                  <div>
                    <dt>Review</dt>
                    <dd>Human review required</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{typeName(selectedAction.status)}</dd>
                  </div>
                </dl>
                <h3>Required state</h3>
                {selectedAction.preconditions.map((p) => (
                  <p className="definition-rule" key={p.property}>
                    <code>{p.property}</code>
                    <span>is</span>
                    <strong>{String(p.equals)}</strong>
                  </p>
                ))}
                <h3>Changes</h3>
                {selectedAction.effects.map((effect) => (
                  <p className="definition-rule" key={effect.property}>
                    <code>{effect.property}</code>
                    <ArrowRight size={14} />
                    <strong>{String(effect.set)}</strong>
                  </p>
                ))}
                <h3>Inputs</h3>
                <ul className="definition-usage">
                  {selectedAction.parameters.map((p) => (
                    <li key={p.id}>
                      <strong>
                        <ReferenceText text={p.title} links={false} />
                      </strong>
                      <code>{p.id}</code>
                      <span>
                        {typeName(p.type)} ·{" "}
                        {p.required ? "Required" : "Optional"}
                        {"min_length" in p
                          ? ` · At least ${p.min_length} characters`
                          : ""}
                      </span>
                    </li>
                  ))}
                </ul>
                <h3>Before making the change</h3>
                <ul className="definition-checks">
                  {selectedAction.checks.map((check) => (
                    <li key={check}>{check}</li>
                  ))}
                </ul>
                <DefinitionText body={selectedAction.body} />
                <Source path={selectedAction.source} />
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
