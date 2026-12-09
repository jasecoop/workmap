export type CanvasPosition = { x: number; y: number };
export type LifecycleState = {
  position?: CanvasPosition;
  value: string;
  label: string;
  initial: boolean;
  terminal: boolean;
};
export type ObjectMention = { object: string; label: string };
export type ProcessReference = {
  id: string;
  process: string;
  position?: CanvasPosition;
};
export type ProcessHandoff = {
  id: string;
  title: string;
  from: string;
  to: string;
  kind: "handoff" | "feedback" | "information";
  object: string | null;
  notes: string;
};
export type LifecycleTransition = {
  mentions?: ObjectMention[];
  handles?: {
    input?: [
      "left" | "right" | "top" | "bottom",
      "left" | "right" | "top" | "bottom",
    ];
    output?: [
      "left" | "right" | "top" | "bottom",
      "left" | "right" | "top" | "bottom",
    ];
  };
  position?: CanvasPosition;
  id: string;
  title: string;
  from: string | null;
  to: string | null;
  action: string | null;
  step: string | null;
  trigger: "manual" | "automatic" | "external";
  notes: string;
  // Tool record IDs this step uses (for example HubSpot, Gmail).
  tools?: string[];
  // How the step is done today, and what it could become. Without
  // `automation`, an automatic step is automated and anything else manual.
  automation?: "manual" | "assisted" | "automated" | null;
  automation_potential?: "manual" | "assisted" | "automated" | null;
  // Who does it (a person's ID), which agent runs it or helps, and who must
  // approve it before the work moves on.
  by?: string | null;
  agent?: string | null;
  approval?: string | null;
  // How to do the step well: one short point per line.
  instructions?: string[];
};
export type StartAsker = { person?: string; group?: string; name?: string };
export type StartEvent =
  | { kind: "parent" }
  | { kind: "manual"; who?: StartAsker[]; channels?: string[] }
  | {
      kind: "schedule";
      frequency: "daily" | "weekly" | "monthly";
      time: string;
      timezone: string;
      weekday: number;
      // Several weekdays ("every Monday and Thursday"); `weekday` is the first.
      weekdays?: number[];
      day: number;
    }
  | {
      kind: "object-change";
      object: string;
      property: string;
      value: string | null;
    }
  | {
      kind: "process";
      process: string;
      signal: "completed" | "handoff";
      handoff_object?: string | null;
    }
  | { kind: "external"; source: string; event: string };
export type ProcessStart = {
  id: string;
  // The name shown on the map; the trigger's description is used without one.
  label?: string;
  event: StartEvent;
  target: string | null;
  position?: CanvasPosition;
  handles?: [
    "left" | "right" | "top" | "bottom",
    "left" | "right" | "top" | "bottom",
  ];
};
export type ProcessContainer = {
  starts?: ProcessStart[];
  references?: ProcessReference[];
  handoffs?: ProcessHandoff[];
  position?: CanvasPosition;
  id: string;
  title: string;
  object: string | null;
  state_property: string | null;
  parent: string | null;
  notes: string;
  states: LifecycleState[];
  transitions: LifecycleTransition[];
  issues?: string[];
};
export type Lifecycle = {
  version: number;
  notes: string;
  containers: ProcessContainer[];
};
export const emptyLifecycle = (): Lifecycle => ({
  version: 1,
  notes: "",
  containers: [],
});
