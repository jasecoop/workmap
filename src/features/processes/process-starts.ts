import type { ProcessStart, StartEvent } from "./lifecycle-types";

export const startKinds = {
  manual: "Someone asks for it",
  "object-change": "A record changes",
  schedule: "On a schedule",
  process: "Another workflow finishes",
  parent: "Its parent process starts it",
  external: "Something happens in another tool",
};
export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const list = (items: string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
export const scheduleDays = (e: { weekday: number; weekdays?: number[] }) =>
  [...(e.weekdays?.length ? e.weekdays : [e.weekday])].sort(
    (a, b) => ((a + 6) % 7) - ((b + 6) % 7),
  );
const ordinal = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
export function scheduleText(e: Extract<StartEvent, { kind: "schedule" }>) {
  const when =
    e.frequency === "daily"
      ? "every day"
      : e.frequency === "weekly"
        ? `every ${list(scheduleDays(e).map((d) => WEEKDAYS[d]))}`
        : `on the ${ordinal(e.day)} of every month`;
  return `${when} at ${e.time}`;
}
export function newStartEvent(kind: StartEvent["kind"]): StartEvent {
  switch (kind) {
    case "schedule":
      return {
        kind,
        frequency: "daily",
        time: "09:00",
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        weekday: 1,
        day: 1,
      };
    case "object-change":
      return { kind, object: "", property: "", value: null };
    case "process":
      return { kind, process: "", signal: "completed" };
    case "external":
      return { kind, source: "", event: "" };
    default:
      return { kind };
  }
}
export function startLabel(
  start: ProcessStart,
  names: (id: string) => string = (id) => id,
) {
  if (start.label?.trim()) return start.label.trim();
  const e = start.event;
  switch (e.kind) {
    case "manual":
      return "Someone asks for it";
    case "parent":
      return "Started by parent";
    case "schedule": {
      const text = scheduleText(e);
      return text.charAt(0).toUpperCase() + text.slice(1);
    }
    case "object-change":
      return `${names(e.object)} · ${e.property} ${e.value === null ? "changes" : `becomes ${e.value}`}`;
    case "process":
      return `${names(e.process)} · ${e.signal === "completed" ? "completed" : "handoff received"}`;
    case "external":
      return `${e.source} · ${e.event}`;
  }
}
