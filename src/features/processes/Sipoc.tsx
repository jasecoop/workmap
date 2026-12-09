// SIPOC on a workflow's details page (Paper board ⑨): five stage cards that
// scroll sideways. Each item is its own box that can be renamed in place,
// dragged to reorder and removed. "+ Add" opens a window to pick a person,
// department, tool or record, or to type a name.
import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type ComponentType,
} from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  ChevronRight,
  GripVertical,
  Plus,
  Search,
  Truck,
  Users,
  Workflow,
  X,
} from "lucide-react";
import brain from "@/lib/brain";
import { referenceText } from "@/lib/entity-references.mjs";
import { ToolLogo, logoSlug } from "@/lib/tool-logo";
import { EntityLink } from "../references/EntityLink";
import { EditableText } from "./EditableText";
import {
  slugId,
  type DetailCard,
  type SipocDraft,
} from "./process-details-model";
import "./sipoc.css";

type Process = (typeof brain.processes)[number];
type Kind = keyof SipocDraft;
type Choice =
  | { type: "person" | "group" | "tool" | "object"; id: string; name: string }
  | { type: "name"; name: string };

const STAGE = {
  suppliers: {
    icon: Truck,
    title: "Suppliers",
    hint: "Who provides it",
    noun: "supplier",
  },
  inputs: {
    icon: ArrowDownToLine,
    title: "Inputs",
    hint: "What goes in, and where it's found",
    noun: "input",
  },
  outputs: {
    icon: ArrowUpFromLine,
    title: "Outputs",
    hint: "What comes out, and where it lands",
    noun: "output",
  },
  customers: {
    icon: Users,
    title: "Customers",
    hint: "Who receives it",
    noun: "customer",
  },
} satisfies Record<
  Kind,
  {
    icon: ComponentType<{ size?: number }>;
    title: string;
    hint: string;
    noun: string;
  }
>;
const ORDER: (Kind | "process")[] = [
  "suppliers",
  "inputs",
  "process",
  "outputs",
  "customers",
];
const isRecord = (kind: Kind) => kind === "inputs" || kind === "outputs";

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

export function Sipoc({
  sipoc,
  process,
  mapped,
  onChange,
  onRemove,
}: {
  sipoc: SipocDraft;
  process?: Process;
  mapped: boolean;
  onChange: (sipoc: SipocDraft) => void;
  onRemove: (kind: Kind, id: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(true);
  // Which card's add window is open, and for a link, which item it links.
  const [adding, setAdding] = useState<{ kind: Kind; link?: string } | null>(
    null,
  );
  const checkMore = () => {
    const el = scroller.current;
    if (el) setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };
  useEffect(checkMore, []);
  const update = (kind: Kind, cards: DetailCard[]) =>
    onChange({ ...sipoc, [kind]: cards });
  function apply(kind: Kind, choice: Choice, linkId?: string) {
    const link =
      choice.type === "name"
        ? {}
        : choice.type === "object"
          ? { object: choice.id }
          : { [choice.type]: choice.id };
    if (linkId) {
      update(
        kind,
        sipoc[kind].map((c) =>
          c.id === linkId
            ? {
                ...c,
                person: undefined,
                group: undefined,
                tool: undefined,
                ...link,
              }
            : c,
        ),
      );
      return;
    }
    const taken = Object.values(sipoc)
      .flat()
      .map((c) => c.id);
    const card: DetailCard = {
      id: slugId(choice.name, taken),
      title: choice.name,
      object: null,
      ...link,
      // A mapped workflow ties each input and output to who supplies or
      // receives it; start with all of them.
      ...(kind === "inputs"
        ? { supplied_by: mapped ? sipoc.suppliers.map((s) => s.id) : [] }
        : kind === "outputs"
          ? { received_by: mapped ? sipoc.customers.map((c) => c.id) : [] }
          : {}),
    };
    update(kind, [...sipoc[kind], card]);
  }
  return (
    <section className="pd-sipoc" aria-labelledby="pd-sipoc-title">
      <div className="pd-section-heading">
        <h2 id="pd-sipoc-title">Inputs and outputs</h2>
      </div>
      <div className="pd-sipoc-viewport">
        <div className="pd-sipoc-scroll" ref={scroller} onScroll={checkMore}>
          {ORDER.map((kind, i) => (
            <Fragment key={kind}>
              {/* The work moves left to right, one stage into the next. */}
              {i > 0 && (
                <span className="pd-sipoc-arrow" aria-hidden="true">
                  <ArrowRight />
                </span>
              )}
              {kind === "process" ? (
                <ProcessCard key={kind} process={process} />
              ) : (
                <StageCard
                  key={kind}
                  kind={kind}
                  cards={sipoc[kind]}
                  onReorder={(cards) => update(kind, cards)}
                  onRename={(id, title) =>
                    update(
                      kind,
                      sipoc[kind].map((c) =>
                        c.id === id ? { ...c, title } : c,
                      ),
                    )
                  }
                  onUnlink={(id) =>
                    update(
                      kind,
                      sipoc[kind].map((c) =>
                        c.id === id
                          ? isRecord(kind)
                            ? { ...c, object: null }
                            : {
                                ...c,
                                person: undefined,
                                group: undefined,
                                tool: undefined,
                              }
                          : c,
                      ),
                    )
                  }
                  onRemove={(id) => onRemove(kind, id)}
                  onAdd={(link) => setAdding({ kind, link })}
                />
              )}
            </Fragment>
          ))}
        </div>
        {more && (
          <div className="pd-sipoc-fade">
            <button
              type="button"
              aria-label="Scroll right"
              onClick={() =>
                scroller.current?.scrollBy({ left: 360, behavior: "smooth" })
              }
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {adding && (
        <AddWindow
          kind={adding.kind}
          linking={!!adding.link}
          onClose={() => setAdding(null)}
          onChoose={(choice) => {
            apply(adding.kind, choice, adding.link);
            setAdding(null);
          }}
        />
      )}
    </section>
  );
}

function StageHeading({
  icon: Icon,
  title,
  hint,
  count,
  dark,
}: {
  icon: ComponentType<{ size?: number }>;
  title: string;
  hint: string;
  count?: number;
  dark?: boolean;
}) {
  return (
    <div className="sipoc-heading" data-dark={dark || undefined}>
      <span className="sipoc-icon" aria-hidden="true">
        <Icon size={16} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{hint}</p>
      </div>
      {count !== undefined && count > 0 && (
        <span className="sipoc-count">{count}</span>
      )}
    </div>
  );
}

function StageCard({
  kind,
  cards,
  onReorder,
  onRename,
  onUnlink,
  onRemove,
  onAdd,
}: {
  kind: Kind;
  cards: DetailCard[];
  onReorder: (cards: DetailCard[]) => void;
  onRename: (id: string, title: string) => void;
  onUnlink: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd: (link?: string) => void;
}) {
  const stage = STAGE[kind];
  const [dragging, setDragging] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  function moveTo(targetId: string) {
    if (!dragging || dragging === targetId) return;
    const from = cards.findIndex((c) => c.id === dragging);
    const to = cards.findIndex((c) => c.id === targetId);
    const next = [...cards];
    next.splice(to, 0, ...next.splice(from, 1));
    onReorder(next);
  }
  function nudge(id: string, by: -1 | 1) {
    const from = cards.findIndex((c) => c.id === id);
    const to = from + by;
    if (to < 0 || to >= cards.length) return;
    const next = [...cards];
    next.splice(to, 0, ...next.splice(from, 1));
    onReorder(next);
  }
  return (
    <div className="pd-sipoc-card sipoc-card" data-kind={kind}>
      <StageHeading
        icon={stage.icon}
        title={stage.title}
        hint={stage.hint}
        count={cards.length}
      />
      <ul className="sipoc-items">
        {cards.map((card) => (
          <li
            key={card.id}
            className="sipoc-item"
            data-dragging={dragging === card.id || undefined}
            draggable={armed === card.id}
            onDragStart={(e) => {
              setDragging(card.id);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragEnter={() => moveTo(card.id)}
            onDragOver={(e) => e.preventDefault()}
            onDragEnd={() => {
              setDragging(null);
              setArmed(null);
            }}
          >
            <button
              type="button"
              className="sipoc-handle"
              aria-label={`Move ${card.title}. Use the up and down arrow keys.`}
              onPointerDown={() => setArmed(card.id)}
              onPointerUp={() => !dragging && setArmed(null)}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  nudge(card.id, -1);
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  nudge(card.id, 1);
                }
              }}
            >
              <GripVertical aria-hidden="true" />
            </button>
            {isRecord(kind) ? (
              <RecordItem
                card={card}
                onRename={onRename}
                onUnlink={onUnlink}
                onLink={() => onAdd(card.id)}
              />
            ) : (
              <PartyItem
                card={card}
                onRename={onRename}
                onUnlink={onUnlink}
                onLink={() => onAdd(card.id)}
              />
            )}
            <button
              type="button"
              className="sipoc-remove"
              aria-label={`Remove ${card.title}`}
              onClick={() => onRemove(card.id)}
            >
              <X aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {!cards.length && <p className="sipoc-empty">{emptyHint(kind)}</p>}
      <button type="button" className="sipoc-add" onClick={() => onAdd()}>
        <Plus aria-hidden="true" /> Add {stage.noun}
      </button>
    </div>
  );
}

const emptyHint = (kind: Kind) =>
  kind === "suppliers"
    ? "A person, department or tool that provides what goes in."
    : kind === "customers"
      ? "Who receives what comes out."
      : kind === "inputs"
        ? "What goes in, like an enquiry or an order."
        : "What the customer gets.";

/** A supplier or customer: a person, department, tool, or just a name. */
function PartyItem({
  card,
  onRename,
  onUnlink,
  onLink,
}: {
  card: DetailCard;
  onRename: (id: string, title: string) => void;
  onUnlink: (id: string) => void;
  onLink: () => void;
}) {
  const person = card.person
    ? brain.people.find((p) => p.id === card.person)
    : null;
  const group = card.group
    ? brain.groups.find((g) => g.id === card.group)
    : null;
  const tool = card.tool ? brain.tools.find((t) => t.id === card.tool) : null;
  const href = person
    ? `#/people/${person.id}`
    : group
      ? "#/business-map/departments"
      : tool
        ? `#/tools/${tool.id}`
        : null;
  const label = person
    ? ["Person", person.role].filter(Boolean).join(" · ")
    : group
      ? "Department"
      : tool
        ? "Tool"
        : null;
  return (
    <>
      <span
        className="sipoc-mark"
        data-type={person ? "person" : group ? "group" : tool ? "tool" : "name"}
        aria-hidden="true"
      >
        {person ? (
          initials(referenceText(person.title))
        ) : group ? (
          <span className="sipoc-dot" style={{ background: group.color }} />
        ) : tool ? (
          <ToolLogo
            slug={logoSlug(tool.title)}
            size={15}
            fallback={tool.title[0]}
          />
        ) : (
          initials(card.title) || "?"
        )}
      </span>
      <div className="sipoc-body">
        <EditableText
          className="sipoc-title"
          value={card.title}
          placeholder="Name it"
          label="Name"
          onChange={(title) => title.trim() && onRename(card.id, title.trim())}
        />
        <div className="sipoc-sub">
          {label && href ? (
            <>
              <a href={href}>{label}</a>
              <button
                type="button"
                className="sipoc-text-button"
                onClick={() => onUnlink(card.id)}
              >
                Unlink
              </button>
            </>
          ) : (
            <button
              type="button"
              className="sipoc-text-button"
              onClick={onLink}
            >
              Link a person, department or tool
            </button>
          )}
        </div>
      </div>
    </>
  );
}

/** An input or output: a record, and the tool where it lives. */
function RecordItem({
  card,
  onRename,
  onUnlink,
  onLink,
}: {
  card: DetailCard;
  onRename: (id: string, title: string) => void;
  onUnlink: (id: string) => void;
  onLink: () => void;
}) {
  return (
    <div className="sipoc-body">
      <EditableText
        className="sipoc-title"
        value={card.title}
        placeholder="Name it"
        label="Name"
        onChange={(title) => title.trim() && onRename(card.id, title.trim())}
      />
      <div className="sipoc-meta">
        {card.object ? (
          <>
            <EntityLink
              kind="object"
              id={card.object}
              size="sm"
              onRemove={() => onUnlink(card.id)}
            />
            <SourceTool object={card.object} />
          </>
        ) : (
          <button type="button" className="sipoc-link-record" onClick={onLink}>
            <Plus aria-hidden="true" /> Link a record
          </button>
        )}
      </div>
    </div>
  );
}

/** Where an object's records live, from its Intelligence source file. */
function SourceTool({ object }: { object: string }) {
  const source = brain.intelligence?.sources.find((s) => s.object === object);
  if (!source?.primary)
    return (
      <>
        <span className="sipoc-in">in</span>
        <a className="pd-unknown-source" href="#/intelligence/sources">
          Where does this live?
        </a>
      </>
    );
  const id = source.primary.tool;
  const tool = brain.tools.find((t) => t.id === id);
  const name = tool?.title ?? id.charAt(0).toUpperCase() + id.slice(1);
  return (
    <>
      <span className="sipoc-in">in</span>
      <a
        className="sipoc-tool"
        href={tool ? `#/tools/${tool.id}` : "#/intelligence/sources"}
      >
        <ToolLogo slug={logoSlug(name)} size={13} fallback={null} />
        {name}
      </a>
      {source.primary.reads && (
        <span className="sipoc-reads">{source.primary.reads}</span>
      )}
    </>
  );
}

/** Pick a person, department or tool (or a record, for inputs and outputs),
 * or add the typed text as a plain name. */
function AddWindow({
  kind,
  linking,
  onClose,
  onChoose,
}: {
  kind: Kind;
  linking: boolean;
  onClose: () => void;
  onChoose: (choice: Choice) => void;
}) {
  const stage = STAGE[kind];
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"all" | "person" | "group" | "tool">("all");
  const [active, setActive] = useState(0);
  const all: Extract<Choice, { id: string }>[] = isRecord(kind)
    ? brain.objects.map((o) => ({
        type: "object" as const,
        id: o.id,
        name: o.name,
      }))
    : [
        ...brain.people.map((p) => ({
          type: "person" as const,
          id: p.id,
          name: referenceText(p.title),
        })),
        ...brain.groups.map((g) => ({
          type: "group" as const,
          id: g.id,
          name: g.name,
        })),
        ...brain.tools.map((t) => ({
          type: "tool" as const,
          id: t.id,
          name: t.title,
        })),
      ];
  const q = query.trim().toLowerCase();
  const results = all.filter(
    (c) =>
      (tab === "all" || c.type === tab) && c.name.toLowerCase().includes(q),
  );
  const options: Choice[] = [
    ...results,
    ...(q && !linking ? [{ type: "name" as const, name: query.trim() }] : []),
  ];
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const title = isRecord(kind)
    ? linking
      ? `Link a record to this ${stage.noun}`
      : `Add an ${stage.noun}`
    : linking
      ? `Link this ${stage.noun}`
      : `Add a ${stage.noun}`;
  return (
    <div
      className="sipoc-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="sipoc-window"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <div>
            <h3>{title}</h3>
            <p>
              {kind === "suppliers"
                ? "Who provides what goes into this workflow?"
                : kind === "customers"
                  ? "Who receives what this workflow produces?"
                  : kind === "inputs"
                    ? "Which record goes in? Where it lives comes from Intelligence."
                    : "Which record comes out? Where it lands comes from Intelligence."}
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="sipoc-window-controls">
          <label className="sipoc-search">
            <Search aria-hidden="true" />
            <input
              autoFocus
              value={query}
              placeholder={
                isRecord(kind)
                  ? "Search records or type a name"
                  : "Search or type a name"
              }
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(a + 1, options.length - 1));
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                }
                if (e.key === "Enter" && options[active]) {
                  e.preventDefault();
                  onChoose(options[active]);
                }
              }}
            />
          </label>
          {!isRecord(kind) && (
            <div className="sipoc-tabs" role="tablist">
              {(
                [
                  ["all", "All"],
                  ["person", "People"],
                  ["group", "Departments"],
                  ["tool", "Tools"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => {
                    setTab(value);
                    setActive(0);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <ul className="sipoc-results" role="listbox">
          {results.map((choice, i) => (
            <li key={`${choice.type}:${choice.id}`}>
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => onChoose(choice)}
              >
                <ChoiceMark choice={choice} />
                <span className="sipoc-result-text">
                  {choice.name}
                  <small>{choiceLabel(choice)}</small>
                </span>
                {i === active && <kbd>↵</kbd>}
              </button>
            </li>
          ))}
          {!results.length && (
            <li className="sipoc-results-empty">
              {all.length
                ? "Nothing matches."
                : isRecord(kind)
                  ? "No records yet. Add them under Building blocks → Objects."
                  : "No people, departments or tools yet."}
            </li>
          )}
        </ul>
        {q && !linking && (
          <button
            type="button"
            className="sipoc-add-name"
            data-active={active === results.length || undefined}
            onMouseEnter={() => setActive(results.length)}
            onClick={() => onChoose({ type: "name", name: query.trim() })}
          >
            <span className="sipoc-mark" data-type="new" aria-hidden="true">
              <Plus />
            </span>
            <span className="sipoc-result-text">
              Add "{query.trim()}" as a name
              <small>
                {isRecord(kind)
                  ? "For something that isn't a record yet"
                  : `For a ${stage.noun} that isn't a person, department or tool yet`}
              </small>
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

function choiceLabel(choice: Extract<Choice, { id: string }>) {
  if (choice.type === "person") {
    const role = brain.people.find((p) => p.id === choice.id)?.role;
    return ["Person", role].filter(Boolean).join(" · ");
  }
  return choice.type === "group"
    ? "Department"
    : choice.type === "tool"
      ? "Tool"
      : "Record";
}

function ChoiceMark({ choice }: { choice: Extract<Choice, { id: string }> }) {
  if (choice.type === "person")
    return (
      <span className="sipoc-mark" data-type="person" aria-hidden="true">
        {initials(choice.name)}
      </span>
    );
  if (choice.type === "group")
    return (
      <span className="sipoc-mark" data-type="group" aria-hidden="true">
        <span
          className="sipoc-dot"
          style={{
            background: brain.groups.find((g) => g.id === choice.id)?.color,
          }}
        />
      </span>
    );
  if (choice.type === "tool")
    return (
      <span className="sipoc-mark" data-type="tool" aria-hidden="true">
        <ToolLogo
          slug={logoSlug(choice.name)}
          size={15}
          fallback={choice.name[0]}
        />
      </span>
    );
  return <span className="sipoc-mark" data-type="object" aria-hidden="true" />;
}

/** The processes inside this one: subprocesses drawn in it, and shared
 * workflows it uses. */
function ProcessCard({ process }: { process?: Process }) {
  const containers = process?.lifecycle?.containers ?? [];
  const states = containers.reduce((n, c) => n + c.states.length, 0);
  const actions = containers.reduce((n, c) => n + c.transitions.length, 0);
  const inside = [
    ...containers
      .filter((c) => c.parent)
      .map((c) => ({
        id: c.id,
        title: c.title,
        kind: "Subprocess",
        href: `#/processes/${process!.id}`,
      })),
    ...containers
      .flatMap((c) => c.references ?? [])
      .map((r) => brain.processes.find((p) => p.id === r.process))
      .filter((p): p is Process => !!p)
      .map((p) => ({
        id: p.id,
        title: referenceText(p.title),
        kind: "Shared",
        href: `#/processes/${p.id}`,
      })),
  ];
  return (
    <div className="pd-sipoc-card pd-sipoc-process">
      <StageHeading
        icon={Workflow}
        dark
        title="Process"
        hint={
          process
            ? states || actions
              ? `${states} states · ${actions} actions`
              : "Nothing mapped yet"
            : "Nothing mapped yet"
        }
      />
      {inside.length > 0 ? (
        <ul>
          {inside.map((item) => (
            <li key={item.kind + item.id}>
              <a href={item.href} className="pd-process-row">
                <span>{item.title}</span>
                <small>
                  {item.kind === "Shared" ? "Shared workflow" : item.kind}
                </small>
                <ChevronRight aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pd-list-hint">
          {process
            ? "No processes inside this one yet. Add them on the map."
            : "Draw the steps on the map once this is saved."}
        </p>
      )}
      {process && (
        <a className="pd-open-map" href={`#/processes/${process.id}`}>
          <ArrowRight aria-hidden="true" /> Open the map
        </a>
      )}
    </div>
  );
}
