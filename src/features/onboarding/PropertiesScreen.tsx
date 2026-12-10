// Check your records (Paper: "Onboarding · step progress, skip, properties",
// board ②). The properties Claude Code read from the connected tools, on the
// record each belongs to. Drag a property to another record (or tap its
// handle, then the record), remove it with ×, rename it in place.
import { useEffect, useState, type DragEvent } from "react";
import { GripVertical, Plus, X } from "lucide-react";
import { insightsOf } from "./onboarding-model";
import {
  addCheckedRecord,
  addProperty,
  guessedProperties,
  moveProperty,
  namedRecords,
  propertyCount,
  propertySources,
  removeCheckedRecord,
  removeProperty,
  renameProperty,
  type RecordProperties,
  type RecordProperty,
} from "./records-check";
import { Title, type ScreenProps } from "./screens";
import "./properties-screen.css";

const dragType = "application/x-workmap-property";
const tray = "\u0000tray";
const list = (items: string[]) =>
  items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

export function PropertiesScreen({
  answers,
  update,
  heading,
  profile,
  claudeCode,
}: ScreenProps) {
  const map = answers.properties;
  // Without Claude Code nothing will read the tools: start from the records
  // named so far, for the person to fill in.
  const seed = !claudeCode && !map;
  useEffect(() => {
    if (seed)
      update({
        properties: namedRecords(
          answers.records,
          answers.flow,
          insightsOf(profile),
        ),
      });
  }, [seed]); // eslint-disable-line react-hooks/exhaustive-deps

  // A property picked up by tapping its handle, to place by tapping a record.
  const [held, setHeld] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  if (!map)
    return (
      <>
        <Title
          heading={heading}
          title="Do these properties belong to these records?"
        />
        <p className="onb-reading">
          <span className="onb-spinner" aria-hidden="true" />
          Claude is reading the fields in{" "}
          {list(answers.tools.map((t) => t.title)) || "your tools"}…
        </p>
      </>
    );

  const set = (next: RecordProperties) => update({ properties: next });
  const place = (id: string, to: string) => {
    set(moveProperty(map, id, to === tray ? null : to));
    setHeld(null);
    setOver(null);
  };
  const dropOn = (to: string) => ({
    "data-over": over === to || undefined,
    "data-ready": held ? true : undefined,
    onClick: () => held && place(held, to),
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(dragType)) return;
      e.preventDefault();
      setOver(to);
    },
    onDragLeave: () => setOver((o) => (o === to ? null : o)),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData(dragType);
      if (id) place(id, to);
    },
  });
  const heldName = held
    ? [...map.unplaced, ...map.records.flatMap((r) => r.properties)].find(
        (p) => p.id === held,
      )?.name
    : undefined;
  const count = propertyCount(map);
  const sources = propertySources(map);
  const guesses = guessedProperties(map);
  const row = (p: RecordProperty, where: string) => (
    <PropertyRow
      key={p.id}
      property={p}
      held={held === p.id}
      onHold={() => setHeld((h) => (h === p.id ? null : p.id))}
      onRename={(name) => set(renameProperty(map, p.id, name))}
      onRemove={() => set(removeProperty(map, p.id))}
      where={where}
    />
  );

  return (
    <>
      <div className="onb-props-head">
        <Title
          heading={heading}
          title="Do these properties belong to these records?"
          help="We read them from the tools you connected. Drag a property to the record it belongs to, or remove it. Click a name to rename it."
        />
        {count > 0 && (
          <div className="onb-props-tally">
            <strong>
              {count} {count === 1 ? "property" : "properties"}
            </strong>
            {sources.length > 0 && <span>from {list(sources)}</span>}
          </div>
        )}
      </div>
      {guesses.count > 0 && (
        <p className="onb-props-guessed">
          <span className="onb-prop-guess">Guess</span>
          {guesses.tools.length
            ? `We couldn’t read ${list(guesses.tools)}, so these are typical fields, not yours. Connect ${guesses.tools.length === 1 ? "it" : "them"} to Claude to use your real ones.`
            : "These are typical fields, not read from your tools. Check them, or connect your tools to Claude to use your real ones."}
        </p>
      )}
      {held && (
        <p className="onb-props-held" role="status">
          Tap the record “{heldName}” belongs to.
        </p>
      )}
      {map.unplaced.length > 0 && (
        <div
          className="onb-props-tray"
          role={held ? "button" : undefined}
          tabIndex={held ? 0 : undefined}
          aria-label={held ? `Put ${heldName} back with the unsure ones` : undefined}
          {...dropOn(tray)}
        >
          <strong>Not sure where these go</strong>
          <ul>{map.unplaced.map((p) => row(p, "tray"))}</ul>
        </div>
      )}
      <div className="onb-props-grid">
        {map.records.map((r) => (
          <section
            key={r.name}
            className="onb-props-record"
            aria-label={r.name}
            {...dropOn(r.name)}
          >
            <header>
              <div>
                <strong>{r.name}</strong>
                {(r.sources.length > 0 || r.steps.length > 0) && (
                  <small>
                    {[r.sources.join(" and "), r.steps.join(", ")]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                )}
              </div>
              {held ? (
                <button
                  type="button"
                  className="onb-props-put"
                  onClick={(e) => {
                    e.stopPropagation();
                    place(held, r.name);
                  }}
                >
                  Put here
                </button>
              ) : (
                <span className="onb-props-count">
                  {r.properties.length || ""}
                  <button
                    type="button"
                    className="onb-props-x"
                    aria-label={`Remove the record ${r.name}`}
                    onClick={() => set(removeCheckedRecord(map, r.name))}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </span>
              )}
            </header>
            <ul>{r.properties.map((p) => row(p, r.name))}</ul>
            <AddLine
              label={`Add a property to ${r.name}`}
              placeholder="Add a property"
              onAdd={(name) => set(addProperty(map, r.name, name))}
            />
          </section>
        ))}
      </div>
      <div className="onb-props-new">
        <AddLine
          label="Add a record"
          placeholder="Add a record, e.g. Delivery"
          onAdd={(name) => set(addCheckedRecord(map, name))}
        />
      </div>
    </>
  );
}

function PropertyRow({
  property: p,
  held,
  onHold,
  onRename,
  onRemove,
  where,
}: {
  property: RecordProperty;
  held: boolean;
  onHold: () => void;
  onRename: (name: string) => void;
  onRemove: () => void;
  where: string;
}) {
  // What's typed while renaming; the saved name otherwise.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <li
      className="onb-prop"
      data-held={held || undefined}
      data-where={where}
      data-guessed={p.guessed || undefined}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(dragType, p.id);
        e.dataTransfer.effectAllowed = "move";
      }}
    >
      <button
        type="button"
        className="onb-prop-grip"
        aria-pressed={held}
        aria-label={`Move ${p.name}`}
        onClick={(e) => {
          e.stopPropagation();
          onHold();
        }}
      >
        <GripVertical size={14} aria-hidden="true" />
      </button>
      <input
        className="onb-prop-name"
        aria-label="Property name"
        value={draft ?? p.name}
        maxLength={60}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft?.trim()) onRename(draft);
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            const field = e.currentTarget;
            setDraft(null);
            // Blur after the reset, so the old text isn't saved.
            setTimeout(() => field.blur());
          }
        }}
      />
      <span className="onb-prop-type">{p.type}</span>
      <span
        className="onb-prop-source"
        title={
          p.guessed
            ? `A typical field${p.source ? ` for ${p.source}` : ""}, not read from your tool`
            : p.source && `Read from ${p.source}`
        }
      >
        {p.guessed ? <span className="onb-prop-guess">Guess</span> : p.source}
      </span>
      <button
        type="button"
        className="onb-props-x"
        aria-label={`Remove ${p.name}`}
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </li>
  );
}

function AddLine({
  label,
  placeholder,
  onAdd,
}: {
  label: string;
  placeholder: string;
  onAdd: (name: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    if (draft.trim()) onAdd(draft);
    setDraft("");
  };
  return (
    <label className="onb-prop-add" onClick={(e) => e.stopPropagation()}>
      <Plus size={14} aria-hidden="true" />
      <input
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        maxLength={60}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={add}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        }}
      />
    </label>
  );
}
