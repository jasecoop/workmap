import type { Process } from "./process-data";

// The example shown on Work Maps when a folder has no work maps yet. It lives
// only in the app (no file is written), so people can open it and see a map
// and a sub-process before they make their own.
export const exampleMapId = "workmap-example";

const state = (
  value: string,
  label: string,
  x: number,
  y = 0,
  initial = false,
  terminal = false,
) => ({ value, label, initial, terminal, position: { x, y } });
const step = (
  id: string,
  title: string,
  from: string,
  to: string,
  x: number,
  notes: string,
) => ({
  id,
  title,
  from,
  to,
  trigger: "manual" as const,
  action: null,
  step: null,
  notes,
  position: { x, y: 0 },
});

export const exampleMap = {
  id: exampleMapId,
  title: "Handle a customer order",
  summary: "From an order coming in to the customer having it.",
  status: "draft",
  owner: "You",
  source: "",
  body: "",
  process_role: "process",
  definition_stage: "discovery",
  object: "",
  state_property: "",
  related_objects: [],
  tools: [],
  people: [],
  entry: "",
  terminals: [],
  steps: [],
  transitions: [],
  purpose: "Show how a work map and a sub-process fit together.",
  trigger: { kind: "manual", description: "A customer places an order." },
  prerequisites: "",
  exceptions: "",
  controls: "",
  clarification: "",
  open_questions: [],
  cadence: "",
  example: true,
  sipoc: { suppliers: [], inputs: [], outputs: [], customers: [] },
  lifecycle: {
    version: 1,
    notes: "An example map. It isn't saved to your folder.",
    containers: [
      {
        id: "order",
        title: "Handle a customer order",
        parent: null,
        object: null,
        state_property: null,
        notes: "",
        starts: [
          {
            id: "placed",
            label: "Customer places an order",
            event: {
              kind: "external",
              source: "Customer",
              event: "Places an order",
            },
            target: "state:new",
            position: { x: -400, y: 0 },
          },
        ],
        states: [
          state("new", "New", 0, 0, true),
          state("confirmed", "Confirmed", 640),
          state("shipped", "Shipped", 1600),
          state("delivered", "Delivered", 2240, 0, false, true),
        ],
        transitions: [
          step(
            "confirm",
            "Confirm the order",
            "new",
            "confirmed",
            320,
            "Check stock and send the customer a confirmation.",
          ),
          step(
            "deliver",
            "Deliver the order",
            "shipped",
            "delivered",
            1920,
            "The courier drops it off and the customer signs for it.",
          ),
        ],
        references: [],
        handoffs: [],
      },
      {
        id: "pack-and-ship",
        title: "Pack and ship",
        parent: "order",
        object: null,
        state_property: null,
        notes: "Pick the items, pack them and book the courier.",
        position: { x: 1040, y: -60 },
        states: [
          state("ready", "Ready", 0, 0, true),
          state("packed", "Packed", 640),
          state("booked", "Courier booked", 1280, 0, false, true),
        ],
        transitions: [
          step(
            "pack",
            "Pick and pack the items",
            "ready",
            "packed",
            320,
            "Pick each item, check it and pack it safely.",
          ),
          step(
            "book",
            "Book the courier",
            "packed",
            "booked",
            960,
            "Print the label and book a collection.",
          ),
        ],
        references: [],
        handoffs: [],
      },
    ],
  },
} as unknown as Process;
