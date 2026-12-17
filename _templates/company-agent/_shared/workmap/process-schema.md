# Process graph schema — authoring contract

This is the portable Workmap authoring guide for the currently supported lifecycle version. Workmap validates it; reading and editing these Markdown files does not require the interface. IDs reference definitions in the selected workspace. The full process retains its standard frontmatter; `lifecycle` is an independently versioned field inside it.

## Minimal candidate graph
The following is an illustrative unbound draft, not evidence of an actual process. Place this `lifecycle` field in the process's `process.md` frontmatter. Bind its object/property/action IDs when known.

```yaml
lifecycle:
  version: 1
  notes: Proposed sequence; confirm the entity and responsibilities.
  containers:
    - id: main
      title: Prepare an output
      parent: null
      object: null
      state_property: null
      notes: Unbound draft; no runtime is connected.
      starts:
        - id: requested
          event: { kind: manual }
          target: state:requested
          position: { x: -416, y: 0 }
      states:
        - value: requested
          label: Requested
          initial: true
          terminal: false
          position: { x: 0, y: 0 }
        - value: ready
          label: Ready
          initial: false
          terminal: true
          position: { x: 768, y: 0 }
      transitions:
        - id: prepare
          title: Prepare output
          from: requested
          to: ready
          trigger: manual
          action: null
          step: null
          notes: Replace with the evidenced action and completion checks.
          position: { x: 352, y: 0 }
      references: []
      handoffs: []
```

## Containers, states and actions
- `lifecycle`: `version: 1`, string `notes`, array `containers`.
- Container: stable `id`, `title`, `parent` (null or another container ID), `object` (null or object ID), `state_property` (null or property ID on that object), string `notes`, arrays `states` and `transitions`. `references`, `handoffs` and `starts` are optional arrays.
- State: `value`, `label`, boolean `initial`, boolean `terminal`. Values are unique within the container. Bound enum values must exist on the property; only text/enum properties support state mapping.
- Transition: `id`, `title`, `from` and `to` (state values or null while drafting), `trigger` (`manual`, `automatic`, `external`), `action` (ontology action ID or null), `step` (an existing step ID owned by this process or null), string `notes`. Endpoints must differ when both are connected; terminal states cannot have outgoing transitions.
- Bound actions must target the container object and set its state property to the output state. Their known state preconditions must agree with the input. An external transition cannot bind a platform action. Missing bindings and incomplete paths remain visible as review issues; they are not filled by inference.
- Optional action `mentions`: entries `{ object: <object-id>, label: <text-in-title> }`. This provides inline entity references, not execution semantics.
- Optional transition `tools`: a list of tool record IDs the step uses, for example `[hubspot, gmail]`. Each must be an existing tool; the map shows them on the step's card. The process-level `tools` list stays the summary for the whole process; a step's tools say exactly where each one is used. Naming a tool doesn't connect it or run anything.
- Optional transition `automation`: how the step is done today, `manual`, `assisted` (a person does it with an AI agent's help) or `automated` (an agent runs it). An automated step has `trigger: automatic`, and only an automated step does. Left out, an automatic step counts as automated and anything else as manual.
- Optional transition `automation_potential`: what the step could become (`assisted` or `automated`). Workmap scores a process by its steps (manual 0, AI-assisted half, automated in full) and shows the score now and the possible score.
- Who does a step is a human or AI:
  - Optional transition `by`: the person ID or area (group) ID of the human who does it.
  - Optional transition `agent`: the agent ID when AI does it.
  - Optional transition `ai`: a skill ID or an AI app (`Claude Code`, `Codex`, `Claude`) when AI does it without an agent.
- A review is a step of its own, straight after the action it checks:
  - `after`: the ID of the action it reviews. The action's `to` is null; the review's `to` is where work goes once approved. Its `from` is null.
  - `review`: `via` (`slack`, `email`, `tool` or `in-person`), `where` (the channel, address or tool), `checks` (one short line each) and what each answer looks like there: `approved` and `changes`.
  - `by` or `agent` names who reviews.
  - Changes needed always goes back to the action.
- Optional transition `approval`: the older way to ask for a sign-off (a person ID). Workmap turns it into a review step the next time the step is saved.
- Optional transition `owner`: the department (group) ID or person ID who answers for the step.
- Optional transition `inputs`: a list of object IDs the step reads. What it changes is the process's object moving to the `to` state.
- Optional transition `instructions`: how to do the step well, as a list of short lines (`- Match the payment to the invoice number`). People and agents both follow them; Workmap shows and edits them beside the step.
- Optional transition `file`: the one file the step follows, as a path inside the folder (for example a skill's `skills/<skill>/stages/01-research/CONTEXT.md`, or a person's SOP). When a skill keeps several steps in one file, point at one section with `#` and the start of its heading: `skills/<skill>/SKILL.md#Phase 2`. One step, one file: if a step needs two instruction files, it is two steps. Files the step only loads as background are read from the file itself, never listed here: an ICM-style `## Inputs` table, or else the files its text names in backticks. Workmap shows the file beside the step and never copies it; a step with a `file` needs no `instructions`.
- Optional transition `summary`, only with a `file`: a plain-English version of the file for people, made from it and never edited by hand. `text` is one sentence, `points` a few short lines, `of` the fingerprint of the file (or section) when the summary was made, as `npx workmap check <folder>` prints it (for a whole file, also `shasum -a 256 <file> | cut -c1-12`), and optional `by` (who made it, for example `Claude Code`) and `on` (date). Whenever you change a step's file, rewrite its summary and `of` in the same change. Workmap marks a summary whose `of` no longer matches the file as out of date, and `npx workmap check` lists them.
- Optional container `decisions`: forks, each `{ id, at, question, answers, decided_by, who, from, file, summary, position }`. `at` is the (non-terminal) state where the question is asked (`null` while it isn't connected yet); the steps leaving that state are its answers. `answers` lists the answers in order (`["Yes", "No"]`); each step's `when` names the answer that leads to it. `decided_by` is `agent` (it works the answer out) or `person` (they choose), `who` the agent or person ID, and `from` what the answer is worked out from in plain words (for example `the fact sheet`). Like a step, a decision can name the `file` (or `#Heading` section) its question comes from, with a `summary` made from it. One decision per state.
- Optional transition `when`: the short answer that leads to this step (`Yes`, `No`), shown on the line; for an optional step, what sets it off. `default: true` marks the path taken when no other answer applies (at most one per decision); `optional: true` marks an extra that may not happen at all (its line is dashed, and it doesn't answer the decision). Write conditions as plain words; Workmap never runs them.
- Object/state-property pairs occur at most once per process. Nested container `parent` references must form an acyclic hierarchy.
- Optional `position: { x, y }` uses finite coordinates within ±1,000,000; arrange on the 32-pixel grid. A position is a card's top-left corner. Cards are drawn at: state 260 × 128 px; step 320 × about 224 px, start 320 × 96 px, decision 320 × about 176 px (steps and decisions grow with their rows); subprocess window 320 × 192 px; sticky note 320 × 160 px. Leave at least 96 px between cards. Left to right, put the next card 416 px after a step, start or decision, and 352 px after a state. Stack branches at least 320 px apart. Give every card its own position. Workmap spreads cards that still overlap, but don't rely on it. Layout is presentation, not business meaning.

## Starts
Each start has `id`, `event`, `target`, optional `label` (its name on the map) and optional `position`. Its target is null or one of `state:<value>`, `transition:<id>`, `reference:<id>`, `container:<id>` in its containing map. A start has no incoming connection and at most one outgoing target; multiple starts are alternative entry points.

| Event kind | Additional fields |
|---|---|
| `manual` | Optional `who`: entries with exactly one of `person`, `group` or `name`. Optional `channels`: tool IDs where requests come in. |
| `parent` | None |
| `schedule` | `frequency`: daily/weekly/monthly; `time`: quoted HH:MM; `timezone`: valid IANA name; `weekday`: 0–6 (0 is Sunday); optional `weekdays`: unique 0–6 values for several days, with `weekday` the first; `day`: 1–28. Supply the relevant day selector; examples may include both. |
| `object-change` | `object`, `property`: existing text/enum binding; `value`: null for any change or a valid chosen value |
| `process` | `process`: another existing process ID; `signal`: completed/handoff; optional `handoff_object`: the object ID handed over |
| `external` | Nonempty `source` and `event` descriptions |

These declare eligibility, not subscriptions, schedules or installed integrations. The top-level legacy `trigger` field may remain for compatibility; map Starts are the current structured entry model.

## Subprocess references and handoffs
A local subprocess is another container with its parent's ID. A reusable process reference is `{ id: <placement-id>, process: <process-id>, position: { x, y } }` in `references`. Reuse the existing process file. Recursive process-reference cycles are invalid.

A handoff has `id`, `title`, `from`, `to`, `kind`, `object` and string `notes`. Endpoints are `reference:<placement-id>` or `container:<child-id>` in the same map. `kind` is `handoff`, `information` or `feedback`; `object` is null or an existing object ID. Feedback is allowed; it does not automatically invoke the destination.

## Proposal and canonical file boundaries
A canonical process also has `schema_version: 1`, `kind: process`, stable `id`, `status`, `owner`, date `updated`, `sources`, `definition_stage`, `process_role` and existing process metadata. New processes begin as `status: draft`, `definition_stage: discovery`, with empty legacy `steps`/`transitions` and supporting SIPOC fields. Those compatibility fields are not extra forms the owner must complete. Do not copy steps from other processes or change another definition's stable IDs.

## Details people read

Write for people first. Use short bullet points, one idea per line, never paragraphs. Workmap shows each line on its own and lets people edit them one at a time.

```yaml
purpose: Resolve returns consistently and keep evidence of every decision.
trigger:
  kind: manual
  description: A customer asks to return something from an order.
group: customer-experience        # responsible department ID
owner: mara-finch                 # a person's ID (or a role name)
prerequisites:                    # before you begin
  - Match the return to its order line
  - Confirm proof of purchase
exceptions:
  - Worn items or suspected fraud: escalate to the owner
controls:
  - Keep the approval note and refund reference
open_questions:                   # decisions waiting for a person
  - id: approval-point
    question: Does approval happen before or after inspection?
    for: mara-finch               # person ID, or null
    answer: ""                    # filled in when it's resolved
    answered_at: null
```

Workmap reads a process's inputs and outputs from its map: the object it moves, its first and end states, its Starts ("Who asks") and the processes it hands to. Put them there. `sipoc` is kept for older files but isn't shown.

In `sipoc`, each supplier and customer can link to one record: `person`, `group` (a department) or `tool`, by ID. Inputs and outputs link to an `object`; where that object's records live comes from its file in `intelligence/sources/`.

When you're unsure about a step, add an open question rather than guessing. Read answered questions before you change the workflow, and follow them.

## Validation and interface-independent use
Run `npx workmap check .` from the folder root after authoring changes. It fails on structural and reference errors; derived graph `issues` identify incomplete mappings. Never author `issues` or compiled JSON by hand.

The Markdown files are independently readable. Without Workmap, follow the same owner review: write the process file, add links to its evidence, validate, then ask the owner to confirm. Neither route executes the process or adds it to a parent map without an explicit placement decision.
