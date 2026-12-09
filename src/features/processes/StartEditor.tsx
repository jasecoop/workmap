// "Add a trigger" (Paper board ⑩, row 4): four option cards, the chosen one
// opens its settings, then an optional name for the map.
import { ChoiceSelect } from "@/components/choice-select";
import { useState } from "react";
import { Box, ListChecks, Workflow, X } from "lucide-react";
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
        <ChoiceSelect
          label="Starts at"
          value={value.target ?? ""}
          onChange={(target) =>
            onChange({ ...value, target: target || null, handles: undefined })
          }
          options={[
            { value: "", label: "Connect on the map later" },
            ...targets.map((node) => ({
              value: node.id,
              label: referenceText(node.title),
            })),
          ]}
        />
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
              <ChoiceSelect
                label="Day of the month"
                size="sm"
                className="choice-inline"
                value={String(e.day)}
                onChange={(day) => setEvent({ ...e, day: Number(day) })}
                options={Array.from({ length: 28 }, (_, i) => ({
                  value: String(i + 1),
                  label: String(i + 1),
                }))}
              />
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
          <ChoiceSelect
            label="Time zone"
            size="sm"
            className="choice-inline"
            value={e.timezone}
            onChange={(timezone) => setEvent({ ...e, timezone })}
            options={zones.map((zone) => ({
              value: zone,
              label: zone.replace(/_/g, " "),
            }))}
          />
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
          <ChoiceSelect
            label="Which record"
            value={e.object}
            onChange={(object) =>
              setEvent({ ...e, object, property: "", value: null })
            }
            placeholder="Choose a record…"
            options={brain.objects.map((o) => ({
              value: o.id,
              label: o.name,
              icon: <Box />,
            }))}
          />
        </WindowField>
        <WindowField label="Which field">
          <ChoiceSelect
            label="Which field"
            disabled={!object}
            value={e.property}
            onChange={(property) => setEvent({ ...e, property, value: null })}
            placeholder="Choose a field…"
            options={(object?.properties ?? [])
              .filter((p) => ["text", "enum"].includes(p.type))
              .map((p) => ({
                value: p.id,
                label: p.name ?? p.id,
                icon: <ListChecks />,
              }))}
          />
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
            <ChoiceSelect
              label="New value"
              value={e.value}
              onChange={(value) => setEvent({ ...e, value })}
              options={(property.options ?? []).map((v) => ({
                value: v,
                label: v,
              }))}
            />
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
          <ChoiceSelect
            label="Workflow"
            value={e.process}
            onChange={(process) => setEvent({ ...e, process })}
            placeholder="Choose a workflow…"
            options={brain.processes
              .filter(
                (p) => p.id !== processId && p.process_role !== "company-root",
              )
              .map((p) => ({
                value: p.id,
                label: referenceText(p.title),
                icon: <Workflow />,
              }))}
          />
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
            <ChoiceSelect
              label="What's handed over"
              value={e.handoff_object ?? ""}
              onChange={(object) => {
                const next: typeof e = { ...e, handoff_object: object || null };
                if (!next.handoff_object) delete next.handoff_object;
                setEvent(next);
              }}
              options={[
                { value: "", label: "Not linked" },
                ...brain.objects.map((o) => ({
                  value: o.id,
                  label: o.name,
                  icon: <Box />,
                })),
              ]}
            />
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
