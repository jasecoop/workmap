// "Add a trigger" (Paper board ⑩, row 4): four option cards, the chosen one
// opens its settings, then an optional name for the map.
import { useState } from "react";
import { X } from "lucide-react";
import { ReferenceInput } from "../references/ReferenceInput";
import { referenceText } from "../../lib/entity-references.mjs";
import brain from "../../lib/brain";
import type { ProcessStart, StartAsker, StartEvent } from "./lifecycle-types";
import {
  newStartEvent,
  scheduleDays,
  scheduleText,
  startKinds,
  WEEKDAYS,
} from "./process-starts";
import { ReadBack, Segmented, WindowField } from "./ElementWindow";

const MAIN: { kind: StartEvent["kind"]; help: string }[] = [
  { kind: "manual", help: "A person or team requests the work" },
  { kind: "object-change", help: "A record is created or its status moves on" },
  { kind: "schedule", help: "It runs every day, week or month" },
  { kind: "process", help: "It follows on from another workflow" },
];
const MORE: { kind: StartEvent["kind"]; help: string }[] = [
  {
    kind: "external",
    help: "An event in another tool, like a form submission",
  },
  { kind: "parent", help: "The process this one sits inside starts it" },
];
// Monday first, as people read a week.
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const tools = brain.tools.filter(
  (t) => !t.resourceType || t.resourceType === "tool",
);
const askerName = (a: StartAsker) =>
  a.person
    ? (brain.people.find((p) => p.id === a.person)?.title ?? a.person)
    : a.group
      ? (brain.groups.find((g) => g.id === a.group)?.name ?? a.group)
      : (a.name ?? "");

export function StartEditor({
  value,
  onChange,
  targets,
  processId,
}: {
  value: ProcessStart;
  onChange: (value: ProcessStart) => void;
  targets: { id: string; title: string }[];
  processId: string;
}) {
  const e = value.event;
  const setEvent = (event: StartEvent) => onChange({ ...value, event });
  const [more, setMore] = useState(MORE.some((m) => m.kind === e.kind));
  const options = more ? [...MAIN, ...MORE] : MAIN;
  return (
    <>
      <WindowField label="What starts it">
        <div className="window-options">
          {options.map(({ kind, help }) => {
            const selected = e.kind === kind;
            return (
              <div
                key={kind}
                className="window-option"
                data-selected={selected || undefined}
              >
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => !selected && setEvent(newStartEvent(kind))}
                >
                  <span className="window-radio" aria-hidden="true" />
                  <span>
                    <strong>{startKinds[kind]}</strong>
                    <small>{help}</small>
                  </span>
                </button>
                {selected && (
                  <Settings
                    event={e}
                    setEvent={setEvent}
                    processId={processId}
                  />
                )}
              </div>
            );
          })}
        </div>
        {!more && (
          <button
            type="button"
            className="sipoc-text-button window-more-options"
            onClick={() => setMore(true)}
          >
            More ways to start…
          </button>
        )}
      </WindowField>
      <WindowField
        label="Name on the map"
        optional
        hint="Leave it blank to use the description above."
      >
        <input
          value={value.label ?? ""}
          placeholder={
            e.kind === "schedule"
              ? "e.g. Weekly stock check"
              : "e.g. Customer asks for a quote"
          }
          onChange={(event) => {
            const next: ProcessStart = { ...value, label: event.target.value };
            if (!event.target.value) delete next.label;
            onChange(next);
          }}
        />
      </WindowField>
      <WindowField
        label="Starts with"
        hint="Saving describes when work starts. It doesn't switch on a schedule or listener."
      >
        <select
          value={value.target ?? ""}
          onChange={(event) =>
            onChange({
              ...value,
              target: event.target.value || null,
              handles: undefined,
            })
          }
        >
          <option value="">Connect on the map later</option>
          {targets.map((node) => (
            <option key={node.id} value={node.id}>
              {referenceText(node.title)}
            </option>
          ))}
        </select>
      </WindowField>
    </>
  );
}

function Settings({
  event: e,
  setEvent,
  processId,
}: {
  event: StartEvent;
  setEvent: (event: StartEvent) => void;
  processId: string;
}) {
  if (e.kind === "manual") {
    const who = e.who ?? [];
    const channels = e.channels ?? [];
    const set = (next: { who?: StartAsker[]; channels?: string[] }) => {
      const event: Extract<StartEvent, { kind: "manual" }> = {
        kind: "manual",
        who,
        channels,
        ...next,
      };
      if (!event.who?.length) delete event.who;
      if (!event.channels?.length) delete event.channels;
      setEvent(event);
    };
    const taken = new Set(who.map((a) => a.person ?? a.group ?? ""));
    return (
      <div className="window-option-settings">
        <WindowField label="Who asks" optional>
          <div className="window-chips">
            {who.map((a, i) => (
              <span key={i} className="window-chip">
                {askerName(a)}
                <button
                  type="button"
                  aria-label={`Remove ${askerName(a)}`}
                  onClick={() => set({ who: who.filter((_, j) => j !== i) })}
                >
                  <X />
                </button>
              </span>
            ))}
            <select
              aria-label="Add who asks"
              className="window-chip-add"
              value=""
              onChange={(event) => {
                const [type, id] = event.target.value.split(":");
                if (id)
                  set({
                    who: [
                      ...who,
                      type === "person" ? { person: id } : { group: id },
                    ],
                  });
              }}
            >
              <option value="">+ Add</option>
              <optgroup label="Departments">
                {brain.groups
                  .filter((g) => !taken.has(g.id))
                  .map((g) => (
                    <option key={g.id} value={`group:${g.id}`}>
                      {g.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="People">
                {brain.people
                  .filter((p) => !taken.has(p.id))
                  .map((p) => (
                    <option key={p.id} value={`person:${p.id}`}>
                      {p.title}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>
        </WindowField>
        <WindowField label="Where requests come in" optional>
          {tools.length ? (
            <div className="window-chips">
              {tools.map((tool) => {
                const on = channels.includes(tool.id);
                return (
                  <button
                    key={tool.id}
                    type="button"
                    className="window-chip window-chip-toggle"
                    aria-pressed={on}
                    onClick={() =>
                      set({
                        channels: on
                          ? channels.filter((id) => id !== tool.id)
                          : [...channels, tool.id],
                      })
                    }
                  >
                    {tool.title}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="window-field-hint">
              Add tools in Resources → Tools to choose where requests arrive.
            </p>
          )}
        </WindowField>
      </div>
    );
  }
  if (e.kind === "schedule") {
    const days = scheduleDays(e);
    const zones = [
      ...new Set([e.timezone, "UTC", ...Intl.supportedValuesOf("timeZone")]),
    ];
    return (
      <div className="window-option-settings">
        <Segmented
          label="How often"
          value={e.frequency}
          options={[
            ["daily", "Daily"],
            ["weekly", "Weekly"],
            ["monthly", "Monthly"],
          ]}
          onChange={(frequency) =>
            setEvent(
              frequency === "weekly"
                ? { ...e, frequency, weekdays: days, weekday: days[0] }
                : { ...e, frequency },
            )
          }
        />
        {e.frequency === "weekly" && (
          <WindowField label="On">
            <div className="window-days">
              {WEEK.map((d) => {
                const on = days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={WEEKDAYS[d]}
                    onClick={() => {
                      const next = on
                        ? days.filter((x) => x !== d)
                        : [...days, d];
                      if (!next.length) return;
                      const sorted = scheduleDays({
                        weekday: next[0],
                        weekdays: next,
                      });
                      setEvent({ ...e, weekdays: sorted, weekday: sorted[0] });
                    }}
                  >
                    {WEEKDAYS[d].slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </WindowField>
        )}
        <div className="window-inline">
          {e.frequency === "monthly" && (
            <>
              <span>On day</span>
              <select
                aria-label="Day of the month"
                value={e.day}
                onChange={(event) =>
                  setEvent({ ...e, day: Number(event.target.value) })
                }
              >
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </>
          )}
          <span>at</span>
          <input
            aria-label="Time"
            required
            type="time"
            value={e.time}
            onChange={(event) => setEvent({ ...e, time: event.target.value })}
          />
          <select
            aria-label="Time zone"
            value={e.timezone}
            onChange={(event) =>
              setEvent({ ...e, timezone: event.target.value })
            }
          >
            {zones.map((zone) => (
              <option key={zone}>{zone}</option>
            ))}
          </select>
        </div>
        <ReadBack tone="trigger">
          <span>
            Runs <strong>{scheduleText(e)}</strong> (
            {e.timezone.replace(/_/g, " ")}).
          </span>
        </ReadBack>
      </div>
    );
  }
  if (e.kind === "object-change") {
    const object = brain.objects.find((o) => o.id === e.object);
    const property = object?.properties.find((p) => p.id === e.property);
    return (
      <div className="window-option-settings">
        <WindowField label="Which record">
          <select
            required
            value={e.object}
            onChange={(event) =>
              setEvent({
                ...e,
                object: event.target.value,
                property: "",
                value: null,
              })
            }
          >
            <option value="">Choose a record…</option>
            {brain.objects.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </WindowField>
        <WindowField label="Which field">
          <select
            required
            disabled={!object}
            value={e.property}
            onChange={(event) =>
              setEvent({ ...e, property: event.target.value, value: null })
            }
          >
            <option value="">Choose a field…</option>
            {object?.properties
              .filter((p) => ["text", "enum"].includes(p.type))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name ?? p.id}
                </option>
              ))}
          </select>
        </WindowField>
        <Segmented
          label="Change"
          value={e.value === null ? "any" : "specific"}
          options={[
            ["any", "Any change"],
            ["specific", "Changes to…"],
          ]}
          onChange={(mode) =>
            setEvent({
              ...e,
              value: mode === "any" ? null : (property?.options?.[0] ?? ""),
            })
          }
        />
        {e.value !== null &&
          (property?.type === "enum" ? (
            <select
              aria-label="New value"
              required
              value={e.value}
              onChange={(event) =>
                setEvent({ ...e, value: event.target.value })
              }
            >
              {property.options?.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ) : (
            <input
              aria-label="New value"
              required
              value={e.value}
              onChange={(event) =>
                setEvent({ ...e, value: event.target.value })
              }
            />
          ))}
      </div>
    );
  }
  if (e.kind === "process") {
    return (
      <div className="window-option-settings">
        <WindowField label="Which workflow">
          <select
            required
            value={e.process}
            onChange={(event) =>
              setEvent({ ...e, process: event.target.value })
            }
          >
            <option value="">Choose a workflow…</option>
            {brain.processes
              .filter(
                (p) => p.id !== processId && p.process_role !== "company-root",
              )
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {referenceText(p.title)}
                </option>
              ))}
          </select>
        </WindowField>
        <Segmented
          label="When"
          value={e.signal}
          options={[
            ["completed", "When it finishes"],
            ["handoff", "When it hands over"],
          ]}
          onChange={(signal) => {
            const next: typeof e = { ...e, signal };
            if (signal === "completed") delete next.handoff_object;
            setEvent(next);
          }}
        />
        {e.signal === "handoff" && (
          <WindowField label="What it hands over" optional>
            <select
              value={e.handoff_object ?? ""}
              onChange={(event) => {
                const next: typeof e = {
                  ...e,
                  handoff_object: event.target.value || null,
                };
                if (!next.handoff_object) delete next.handoff_object;
                setEvent(next);
              }}
            >
              <option value="">Not linked</option>
              {brain.objects.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </WindowField>
        )}
      </div>
    );
  }
  if (e.kind === "external")
    return (
      <div className="window-option-settings">
        <WindowField label="Which tool">
          <ReferenceInput
            label="Event source"
            required
            placeholder="e.g. Website form"
            value={e.source}
            onChange={(source) => setEvent({ ...e, source })}
          />
        </WindowField>
        <WindowField label="What happens">
          <ReferenceInput
            label="Event name"
            required
            placeholder="e.g. Submission received"
            value={e.event}
            onChange={(event) => setEvent({ ...e, event })}
          />
        </WindowField>
      </div>
    );
  return (
    <div className="window-option-settings">
      <p className="window-field-hint">
        The parent starts this through its incoming connection. Nothing else to
        set.
      </p>
    </div>
  );
}
