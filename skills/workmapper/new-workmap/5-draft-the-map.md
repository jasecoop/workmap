# Draft the map

Turn their answers into a first draft, in two parts, then check it. Next: [Refine it together](6-refine-it-together.md).

- **Model the things (1–4):** objects, properties, links and actions.
- **Design the process (5–10):** how it starts, every step, connections, details and where records live. Then write it and check it.

Turn their description into the things the work changes, then into the process. Model the things before the steps, and use everything Workmap can record: a map that only has steps leaves out who asks, who checks, what's automated and how it connects to the rest of the work.

Follow the handbook in the Workmap folder: the process modelling guide (`_shared/workmap/processes.md`) for the method and the process schema (`_shared/workmap/process-schema.md`) for every field named below. Read what the workspace already has first (`processes/objects/`, `processes/properties/`, `processes/actions/`, `processes/<id>/`, `people/`, `resources/tools/`, `resources/agents/profiles/` and `intelligence/sources/`), and reuse it. [Check ontology](3-check-ontology.md) may have started the objects and their sources.

## 1. Find what the work changes

- Find the main thing that moves through the work: an order, a quote, a release, a brief. It's usually what the output is a finished version of.
- If the workspace already has it in `processes/objects/`, reuse it and its ID.
- If not, propose a new object with a one-line meaning and confirm it with them before writing it. Don't turn every noun in their answer into an object.

## 2. Choose its properties and stages

- First read the object's existing properties in `processes/properties/<object-id>.*.md`. Reuse each one the work uses, with its ID.
- Add only the properties the work needs that aren't there: one that identifies it, the ones decisions depend on, and a stage property.
- If it already has a stage property, use its options as the states. If the work needs a stage it doesn't have, ask before adding it: other Workmaps may use that property.
- A new stage property's options are the states the thing passes through, in their words: Requested, Quoted, Accepted.
- Note where each property's value comes from, if they said.

## 3. Link it to other things

- Name what it connects to and how: a quote is for a customer, an order has lines.
- Only links the work uses. A link to something that doesn't exist yet becomes an open question.

## 4. Define the actions

- Each change they described is an action: Send quote moves a quote from Drafted to Sent.
- Reuse an action in `processes/actions/` when one already does this. Otherwise write one: its `object`, `preconditions` (the stage it starts from), `effects` (the stage it sets), `parameters` it needs, `checks` and `review: human` when a person must check it.
- Each step that makes that change names it in `action`. Leave `action: null` where the change isn't clear yet.

## 5. Set how it starts

- Write a start for each way the work begins, with the right `event.kind`:
  - `manual`: someone asks. Add `who` (a person or area) and `channels` (the tools requests come in through).
  - `schedule`: on a timetable, with its `frequency`, `time`, `timezone` and day.
  - `object-change`: when a record changes, with the `object`, `property` and `value`.
  - `process`: when another process finishes or hands over.
  - `external`: an outside event, with its `source` and `event`.
- Each start points at the first stage. Several starts are alternative ways in.

## 6. Lay out the steps

For each step they described, follow [Lay out the steps](../lay-out-the-steps.md): name the action, who does it, tools and what it reads, how it's done, the automation, and any choices and checks.

## 7. Connect it to other work

- Detail used only inside this process is a sub-process: a container with this process as its `parent`.
- A sequence that already exists as its own process is a `reference` to it. Don't copy its steps.
- Work that passes to or from another process is a `handoff` (`handoff`, `information` or `feedback`), naming the object handed over.
- Ask before placing the new process on the workspace's top-level map, and where it goes.

## 8. Write the details people read

- `purpose`: one line on why the work exists.
- `group` (the area responsible) and `owner`.
- `prerequisites`: what must be true before starting.
- `exceptions`: what goes wrong and what to do.
- `controls`: what's kept as evidence.
- `open_questions`: each unknown, with `for` set to the person who can answer it.
- Short bullet lines, one idea each.

## 9. Say where the records live

- For each object whose records live in a tool they named, write `intelligence/sources/<object-id>.md`: `primary.tool` and `primary.reads`, plus `also` for tools holding part of it.
- If they didn't say, set `primary: null` and add an open question. Don't guess.

## 10. Write it and check it

- Write `processes/<id>/process.md` with `status: draft` and `definition_stage: discovery`. Lay it out left to right on the 32-pixel grid with room for each card's real size, so nothing overlaps. Steps are 320 px wide, so place cards about 416 px apart and branches 320 px apart (see the card sizes in `process-schema.md`).
- Mark anything you guessed in the step's `notes`. Don't invent steps they didn't describe.
- Run `workmap check` and fix what it reports. Repeat until it passes.

