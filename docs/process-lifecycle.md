# Ontology-backed process definitions

**Workmaps** lists every work map (process). Opening one shows a large editable canvas using the map grid,
filled cards and orthogonal connections. **Add element** offers Start / trigger, State, Action,
Automation, Subprocess and Existing process. Click or drag from the palette, drag cards to arrange
them, and connect handles to define the flow. Click an element to edit it.
**Save process** writes the model and layout to Markdown. **Process details** holds supporting context,
input/output notes and instructions; these are no longer separate tabs. Existing
step files and evidence are preserved, and old tab URLs open the unified view.
The shared application shell and original shadcn content styling remain unchanged.

This implements a definition editor, not a workflow executor. There is no action
execution, schedule, external notification, live process instance or event log.
Automatic transitions are explicitly proposals. No output state is guaranteed by
merely drawing an edge.

## Add a step by describing it

- **+** at the top of the add rail, then click empty map or a line between two steps.
- A blank card appears there: type one line ("@" names objects, people, areas, tools and agents), press Enter.
- The AI that started Workmap (Claude Code or Codex, found from the environment; `WORKMAP_AI=claude|codex|none` chooses) turns it into a draft: one or more actions, a review when the words ask for a check, who does each, tools, inputs and the status after.
- Local only: `/api/describe-step` runs the CLI in the folder with no tools (Claude Code: `--tools ""`, Sonnet by default, `WORKMAP_AI_MODEL` changes it; Codex: read-only sandbox). Nothing is written until Save.
- On a line, the new steps join the path and the steps to the right move over. A status the map's fixed list doesn't allow is left unjoined (Out: Choose…) rather than added.
- New steps wear a blue ring with Reword, Undo and Keep under them. The line becomes each step's instructions file on save.
- No AI connected: Enter adds an unfinished step with the line as its instructions.

## Start events

A **Start / trigger** element defines entry into a map. Its name is generated from
its configuration. Choose a manual start, parent invocation, daily/weekly/monthly
schedule (time and timezone), an object text/enum property change (any change or
a chosen new value), another process's completion/explicit handoff, or an external
source/event name. External sources are descriptions, not connected integrations.
Monthly schedules use days 1–28 to avoid ambiguous missing dates.

Each Start has one outgoing connection to a state, action or process in the same
map, and no incoming connections. Multiple Starts represent alternative entry
points. A disconnected Start can be saved as a draft. Drag a handle to connect,
or select **Starts with** in its editor; choose “Connect on the map later” to
remove that connection. Deleting a target disconnects its Starts; renaming a state
preserves its incoming Start connections. Starts appear in miniature previews.

Start events are stored in optional `lifecycle.containers[].starts`, so existing
files retain their prior behaviour and evidence. Legacy process `trigger` text is
preserved in the file but no longer shown: Details reads how a Workmap starts from
its map.
Action trigger modes remain separate: they describe how an action runs.
A feedback or information handoff never becomes an automatic invocation.

```yaml
starts:
  - id: brief-requested
    event:
      kind: object-change
      object: content-brief
      property: status
      value: requested
    target: state:requested
    position: { x: -320, y: 0 }
    handles: [right, left]
```

Other event shapes: `{ kind: manual }`, `{ kind: parent }`,
`{ kind: schedule, frequency: weekly, time: "09:00", timezone: Europe/London, weekday: 1, day: 1 }`,
`{ kind: process, process: process.content-brief-creation, signal: completed }`,
and `{ kind: external, source: Website form, event: Submission received }`.
Targets use `state:`, `transition:`, `reference:` or `container:` IDs; `null`
means not connected yet. Object/property/value and source-process references are
validated against the selected company. Agents receive the structured definition
and related object/process pointers. These definitions do not install listeners,
run schedules or execute work.

A terminal state can express an intended outcome without another prose field.
An outgoing process connection alone is not proof that the current process has
completed; handoff and completion semantics must remain explicit. Existing
purpose/context text is preserved.

## Canvas navigation and zoom

The header stays **Processes · [company]** at every map depth. The breadcrumb is
anchored inside the canvas at the top left: **Process Map → parent process → current
process**. Its ancestors are clickable; it stays in place while the diagram pans
or zooms. The root link returns to the company canvas. Local nested containers
and references to shared definitions use the same navigation treatment.

Process windows show text below 60% zoom and reveal their miniature graph at
60% and above. Their outer dimensions and connection anchors remain unchanged
at this threshold. Hover-only handles sit above the animated card surface so all
four ports remain reachable when the card lifts or tilts.

At company level, zooming below 35% shows all departments as readable summary
cards. Empty departments remain visible. A separate unassigned summary keeps
processes without an owner department discoverable. Selecting a department focuses
its process windows when present in the current map; otherwise it opens the
Departments directory. Zooming back in restores the connected process view.

**Processes → Departments** lists the selected company's departments, assigned
processes and people/object counts. User-facing “groups” are now departments;
existing canonical group IDs, definitions and references are retained.

## Company navigation and shared processes

`#/processes` is the workspace home (Paper board ②g): the workspace's name, a Local tag, what it's for and where the folder is, then every Workmap A to Z as a card with a small picture of its map (how it starts, its first steps and states), its total step count and when its file last changed (`GET /api/workspace`). A dashed card creates a new Workmap. The right column says how to use the folder with AI (start it in the folder, or link another project with `WORKMAP.md`; `POST /api/workspace/link`) and shows Members & access: a local workspace has one member, you, and moving it to the cloud is the `moveToCloud` cloud slot (ADR 0002). There is no built-in main map: a definition with `process_role: company-root` is listed like any other map, so a business can make one if it wants. A folder with no maps sees an empty state and a built-in example map (`#/processes/workmap-example`), which lives only in the app and is never written to the folder.

Inside a map, the sidebar panel shows the same tree: each map, then the sub-processes on its canvas (its nested lifecycle containers), in flow order. Steps stay on the map. Links can open a sub-process and a step directly: `#/processes/<id>?in=<container>&step=<transition or step>`. Moving into a sub-process on the canvas updates `in` so the tree follows.

A local **Subprocess** is nested in the same file. **Existing process** adds a
reference to another canonical definition. Click its window or zoom into it to
open that definition. Breadcrumbs and zooming out return through the parent path.
References may be shared by several maps; recursive reference cycles are rejected.
Removing a reference removes its placement and attached handoffs, not its definition.

Each container can include these optional fields:

```yaml
references:
  - id: brief
    process: process.content-brief-creation
    position: { x: 0, y: 0 }
  - id: production
    process: process.content-production
    position: { x: 480, y: 0 }
handoffs:
  - id: prepared-brief
    title: Completed brief
    from: reference:brief
    to: reference:production
    kind: handoff
    object: content-brief
    notes: Input to the production procedure.
```

Handoffs connect reference or local-container nodes in the same container
(`reference:<id>` or `container:<id>`). A handoff can also join a process to a
step or state (`transition:<id>`, `state:<value>`), or one step straight to the
next: that's how a map that mixes steps and processes keeps its order. Those
links may have an empty `title`; the map draws them without a name. Kinds are `handoff`, `information` or
`feedback`. Feedback loops are allowed; they do not invoke processes. An organising
container with children/references needs no artificial object or state binding.

Typing `@` in an action name offers company objects. Selecting one stores an
explicit `mentions: [{ object: content-brief, label: Content brief }]` alongside
the title. The label is highlighted on the card and opens its object definition.
Object IDs must exist, and labels must appear in the title. Highlighting is separate
from binding an executable action: a mention alone supplies no state-change effect.

## New process wizard

`#/processes/new` opens a guided wizard (the older form is at `#/processes/new/details`).
It goes wide, then deep, then checks: name and area; what starts it and how it ends;
the big steps, one line each, marked **Action** or **Process** (a process becomes an
empty child map, mapped later); splits and waits drawn on the map itself; who does
each action (human or AI) and which need a review; what happens in each action
(its instructions, with tools and objects it mentions offered as links); and a last
review where guessed steps become open questions. The right-hand side is this same
map, editable at every stage. Editing the step list rebuilds it, keeping each step's
details and review and anything drawn on the map; renaming or deleting a step on
the map changes the list. **Save process** writes one `processes/<id>/process.md`.

## Action and decision windows, and prompt files

The Action window (Paper: "Workmap · action window review", ⑤) is the step's map
card opened up, with how it's done beside it. A review, or a change in another tool,
keeps the one-column window.

- **Left, the card.** A header band in the card's colour: the code, Manual or
  Automation (click to switch), Ready or To finish, and the name. Then In and Out as
  two boxes with an arrow between, each ending in a dashed add row; the object's
  status is a pill inside its chip. Then Runs on (or Done by), Tools and Owner, and
  Review, a switch that shows the review as an item with Open. Every chip opens the
  same menu as on the card (`CardMenu.tsx`). The arrow's settings (answer, default,
  optional, business action, notes) sit folded at the bottom for now.
- **Right, how it's done.** One FOLLOWS chip: its menu offers the step's own file,
  what its agent or skill already follows, files other steps follow, or a pasted
  path or link. Then Summary and File tabs, and a bar saying whether the summary
  still matches the file. The step's own file is written in the window (the File tab
  becomes Write) and saved as `instructions/<process>/<step>.md`; each line is a
  point in its summary. A link can't be checked automatically. A step with nothing
  shows "Write it" or "Link a file or page".
- **Footer.** Remove step; "More: happens in another tool"; Cancel; Save.

A decision asks **Who decides?**, Person or AI. A person: only who picks. AI has
three places its instructions can come from (`source`): **Write them** (rules typed
in the window, saved as `decisions/<process>/<question>.md` with the question and
"Answer with one of: …"), **Use a file** (any file or `#Heading` section, pointed at),
or **Agent or skill** (`who` for an agent, `skill` for a skill, plus an optional
`note`). The optional `ask: { below: 80, who }` sends the question to a person or
area when AI is less than that sure; without it AI's answer stands.

Prompt files are written in the same save as the process (`files` on
`/api/brain/save`, only under `decisions/<process>/` and `instructions/<process>/`)
and are checked with it. They live outside `processes/` because every Markdown
file there needs process frontmatter.

Adding a **Process** on a saved map asks how to start: **Map it with the
Workmapper** (the new-process wizard, which saves the process and places it on
this map) or **Start from scratch** (an empty process to name and draw).

## Responsible department and colour

Optional process frontmatter `group` stores a company department ID (or null; stored under the existing `group` field). Saves
validate it against that company's department definitions. Set it under Process details
→ Edit details → Responsible department, including when creating a process. The map's
reference inspector also links to this editor. Shared process windows use that
department's colour and name wherever referenced. Local child containers inherit the
owning process's group; referenced definitions retain their own assignment.
Unassigned windows are neutral. Individual owners and participating departments
remain separate; group assignment does not partition a cross-department process.

## Canonical files

```text
business-map/objects/<object>.md       properties and permitted state values
business-map/actions/<action>.md      parameters, preconditions, effects, checks
business-map/relationships/<link>.md  relationships between business entities
processes/<id>/process.md             lifecycle containers, states, transitions,
                                     process metadata, step routes and SIPOC
processes/<id>/steps/<step>.md         task instructions, responsibility, evidence
```

Do not add README or schema files inside scanned definition shelves. This guide
lives in application docs; portable Workmap system rules belong in `_shared/workmap/`; company-specific modelling decisions remain in `_meta/`.

The process frontmatter keeps `schema_version: 1` and gains an optional,
independently versioned `lifecycle` mapping. Missing lifecycle data yields an
explicit unmapped view, never inferred transitions. Existing `object` and
`state_property` fields retain their legacy procedure context. They are not a
substitute for a lifecycle container binding. Existing step routes remain in
`transitions`; lifecycle state transitions are nested under each container.

```yaml
lifecycle:
  version: 1
  notes: Proposed mapping; no executor connected.
  containers:
    - id: brief
      title: Content brief preparation
      object: content-brief
      state_property: status
      parent: null
      notes: Starts after a request is recorded.
      states:
        - value: requested
          label: Brief requested
          initial: true
          terminal: false
        - value: in-preparation
          label: In preparation
          initial: false
          terminal: true
      transitions:
        - id: begin
          title: Begin preparing brief
          from: requested
          to: in-preparation
          action: begin-content-brief
          step: process.content-brief-creation.choose-formats
          trigger: manual
          notes: Complete the linked task before recording the state change.
```

This shortened example contains two states. A complete definition would also have a
`ready` completion state and `complete-content-brief` action; in that definition
`in-preparation` is not terminal.

## Binding and validation

- Each container binds one object type and one text/enum property. `object` and
  `state_property` may be null while mapping. Each object/property pair occurs at
  most once within a process definition.
- `parent` is null or a container ID in this process. Cycles are rejected. Separate
  containers can describe independent status dimensions or related objects; their
  hierarchy is organisational and does not itself cause a cross-object action.
- State `value` is the stored value; `label` is presentation only. Enum values must
  match the object property's options. Text properties use explicitly enumerated
  states in the container. Initial/completion flags guide the definition and do
  not initialise or modify records.
- Transition endpoints may be `null` while drafting actions before states.
  Non-null endpoints must exist and differ. Completion states cannot have
  outgoing transitions. Transition IDs are unique within a container. Rework and
  branches are supported through additional transitions.
- A bound action must target the container object and set its state property to
  the transition's output state. Existing state preconditions must agree with the
  input state. Missing input preconditions are surfaced as mapping issues.
- `step` is null or an ID from this process's existing steps. Task routes, inputs,
  outputs and evidence remain intact. A human task need not cause a state change.
- Trigger values: `manual`, `automatic` (proposed), `external` (requires a future
  change-log integration). External transitions cannot bind platform actions.
- Incomplete mappings, missing initial/completion states and unreachable states
  surface as review items. Structural/reference errors reject the entire save.
- Containers, states and transitions may each carry `position: { x, y }`. Coordinates
  must be finite and within ±1,000,000; canvas movement snaps to a 32px grid.
  The canvas keeps every element legible: when saved positions put two cards
  closer than 80px (for example a map written by an agent with states 256 apart),
  it widens the crowded columns and rows for display, keeping their order, and
  moving any element saves the widened layout (`spreadNodes` in
  `src/features/processes/process-map-geometry.ts`). Spacing uses each card's
  size as measured on screen (cards grow with their rows), falling back to
  `CARD_SIZE`. Decisions and sticky notes are included, and cards written at
  the same spot are stacked apart first. Maps with room are unchanged.
- Compiled `issues` are derived and are not authored in Markdown.

## Editing and creating

**New process** creates a draft discovery definition at
`processes/<stable-id>/process.md`, then opens its empty canvas. **Process settings**
binds the focused process to an object and state property. Enum-bound states use
that property's existing values; changing bindings never silently deletes the graph.

Add a **Subprocess** to create a child container with its own states and actions.
Each subprocess is a 320 × 192 px window (10 × 6 grid cells), with a live miniature
of its states, actions, connections and nested subprocesses. Zoom over a window
past 1.65× to focus it; zoom out below 0.55× to return to its parent. Navigation
restores the parent camera around the window; a short cooldown prevents bouncing.
**Open** and the path above the canvas remain explicit navigation alternatives.
Children are stored in the same process's `lifecycle.containers`, using `parent` IDs.
This is nested modelling; Existing process references provide shared definitions without invoking an executor.
Cross-container action connections and multiple outputs from a single action node
are not yet supported; each transition currently has one optional input/output pair.

Actions and automations can be added before states, with null endpoints. Drawing
between two states opens a new action; connecting an action handle opens its editor
with the chosen endpoint. State removal disconnects its actions without deleting
them. Removing a subprocess removes its descendants. **Cmd/Ctrl+Z** undoes draft changes;
**Discard draft** returns to the source. **Save process** validates and saves all
containers together. Node positions persist across reloads and company-scoped drafts
recover unsaved work. Palette clicks and endpoint selectors provide alternatives to
dragging, including on touch screens. Cards expose top, right, bottom and left ports
only on hover. Optional `handles.input` and `handles.output` pairs preserve the
chosen source/target sides; each entry is `left`, `right`, `top` or `bottom`.
Unspecified sides route automatically based on node positions. Hover adds a shadow;
dragging lifts the visual surface 6% and tilts it ±10° without moving the ports.
Reduced-motion preferences disable the transform animation.

Ontology objects and actions are edited through their existing editors. New
procedure steps are still authored in the owning process folder; this change
adds process/lifecycle creation, not a new step-writing engine.

Local saves use the existing staged compiler, company scope and revision conflict
checks. Failed validation leaves canonical files unchanged. Lifecycle drafts are
kept per company/process in browser session storage. A stale draft cannot be
saved over a newer snapshot; Discard draft reloads the page's canonical data.
Workmap saves to the files in the open folder; there is no hosted editing.

## Automation status

Each step (a lifecycle transition) is **manual**, **With AI** (`assisted`) or **automated**: the transition's `automation` field, or, without it, `automated` for an automatic trigger and `manual` otherwise. `by` names the person who does it, `agent` the agent that runs it or helps, and `approval` the person who must approve it. `automation_potential` says what it could become.

- **Codes** (Paper: "Workmap · node codes & on-card editing", ⑧): every node has a short `code` for chat and files: `T` for a trigger (`starts`), `S` for a state, `A` for an action or review (`transitions`), `D` for a decision, then a number, e.g. `A4`. Codes are given when the map is saved, are unique within a map, and are never reused: the container's `last_codes` keeps the highest number given per letter. The logic is in [node-codes.mjs](../src/features/processes/node-codes.mjs). The code sits in a dark tag at the top of each card with the kind's icon inside it (person, bot, shield, diamond, or the trigger's kind).
- **Cards**: every step is an Action card, coloured by who does it: blue for a human (`by`: a person or an area), green for AI (`agent`, or `ai`: a skill or an AI app). Reviews are yellow, decisions dark, triggers peach and states grey. Objects named in a title show as chips in their area's colour. IN and OUT are rows like the others, with a down arrow between them: IN is the map's object at the state the step starts from, then any other objects it reads (`inputs`); OUT is the map's object and the state it leaves it in (`to`), then any other objects it makes or changes, each with the state it leaves them in (`outputs: [{ object, state }]`; the states come from a Workmap that follows that object, else its status property). The state is a pill inside the object's chip, in its area's colour: a lighter tint with a ring on IN, solid on OUT. Below a thin line, rows are an icon, a small label and a chip: DONE BY (or RUNS ON for AI), OWNER and TOOLS. Clicking a chip opens a small menu under it (the code, who does it, owner, tools, IN and OUT); picking changes the draft, and Save writes it. The logic is in [CardMenu.tsx](../src/features/processes/CardMenu.tsx).
- **Rows that lead somewhere** have a faint dark tint to the card's edge and their own port, and the line leaves from that row: an action's REVIEW row (its only way out, to its review), a review's APPROVED and CHANGES rows, and each of a decision's answers. Each names the code it leads to.
- **States**: a plain state is a pill on the line (code, object, state). It is a card only where the object starts (`initial`), ends (`terminal`: End · Done, or End · Stopped with `stopped: true`, for work that ended without the result), or where two or more lines meet (FROM lists their codes).
- **Reviews** (Paper: "Workmap · map nodes", ⑧–⑩): "Needs review" in the step window puts a review step on the arrow after the action (`after`), and moves what's to its right along to make room. Approved carries on to where the action went; Changes needed is a dashed line back to the action. A review says where it's asked (`review.via`, `review.where`), what to check (`review.checks`) and how the reviewer answers (`review.approved`, `review.changes`). Turning it off, or removing the review, puts the action's arrow back.
- **To finish**: a step that isn't finished is paler with a dashed edge and lists what's left, the next thing in bold. An action needs who does it and how (an instructions file, `instructions` or `step`); a review needs who reviews, where it's asked, what to check and how they answer. The logic is in [step-model.mjs](../src/features/processes/step-model.mjs).
- **Display**, top right of the map, picks which rows cards show: Simple (just who does it), Everything, or any mix; In → Out, who does it, owner, tools and approvals are on until changed. Each person's choice is kept in their browser.
- **The step window** asks "Who does it?": Human (a person or an area) or AI (an agent, a skill or an AI app). Choosing AI makes the step automatic and automated.
- **The score** in the row under a process's title weighs manual 0, AI-assisted half and automated in full over all its steps, including subprocesses. "Possible" uses each step's `automation_potential`. External changes aren't counted.

The logic is in [automation.mjs](../src/features/processes/automation.mjs).

Each step can also carry `instructions`: short lines on how to do it well. The step window shows them in its right-hand column, one bullet per line; Enter starts the next line. An older separate instructions file (a `steps/*.md` linked by `step`) still opens from the folded arrow settings at the bottom of the window.

### Decisions and optional extras

A fork says why it forks. A container's `decisions` place a dark card (a diamond in its code) after a state: one question (`Is it a local service business?`), who answers it (`decided_by: agent` or `person`, and `who`) and what from (`from: the fact sheet`). The steps leaving that state are the answers: each has a short `when` (`Yes`, `No`), shown as a row on the decision with the code of the step it leads to, and one may be the `default`. A step marked `optional: true` is an extra that may not happen; its line comes straight from the state, dashed. Like a step, a decision can follow a `file` (where its question comes from) with a `summary`; its window shows them under Instructions with the same Summary, File and Inputs & outputs tabs. Workmap describes the condition; it never evaluates it. Add one from **Add element → Decision**: it starts with the answers Yes and No and no state. Drag from a state into its left side to say where it's asked. Each answer has a dot on the decision's right: drag it onto the step it leads to (anywhere on the card), or onto a state to create a new step there; that step's `when` becomes the answer, and an answer can lead to one step at a time. Click a decision to edit its question, who answers it, its answers (rename, remove, add, choose the default) and its file.

### A step that follows a file

A step can instead name the one file it follows: `file: skills/<skill>/stages/01-research/CONTEXT.md` (a path inside the folder). When a skill keeps several steps in one file, a step follows one section: `file: skills/<skill>/SKILL.md#Phase 2` (the start of its heading). Its fingerprint covers that section only, so editing another phase doesn't mark this summary out of date. This is how a skill is mapped: each instruction file becomes one step. The step window shows the file under How it's done, as Summary and File tabs. What Workmap reads from the file:

- **Summary:** a plain-English `summary` (`text`, `points`) made from the file for people, stamped with `of`, the file's fingerprint, which `npx workmap check` prints for every step without a fresh summary. It can't be edited in Workmap; the file is the one source of truth. When the file changes, the summary dims under "The file changed after this summary was made" with a request to copy into an AI. With no summary, the file's numbered `## Process` steps show directly.
- **File:** the file itself, read from the folder each time the map is built.
- **Inputs & outputs:** what the step works with, in three groups. *From earlier steps*: inputs another step writes, joined to that step (an input path matching another step's output, or a file inside an output folder). *Background*: files it loads to know how to do the work. *Produces*: its `## Outputs` table (Artifact, Location, Format), or else the files its text says it writes, saves or appends, with the later steps that read each one; a `./` path is in the project the agent runs in. All read from the step's `## Inputs` table, or else the existing files its text names in backticks, each with the sentence that names it. A path not found next to the file (or starting with `/`, or `${CLAUDE_SKILL_DIR}/`) is looked up in the folders above it.

"Open in folder" reveals the file in the computer's file manager (`POST /api/step-file/reveal`, local only, paths inside the folder only). Cards show the file's name (with `+N` inputs and outputs), and the arrow leaving a step is labelled with the files it hands on; a step with no file, no instructions and no linked step shows "No instructions file". The map build fails when a step's file is missing or outside the folder; `npx workmap check` also lists out-of-date summaries. Built by `scripts/step-files.mjs`.

## Run history

A future process log should capture object ID, previous state, new state,
timestamp and optional causing action/actor. It must come from actual changes;
editing a process definition must never create log events. A separate process-run
object is needed only when there is a distinct execution identity to track.

## Reference

Adapted concepts, not copied product implementation:
- [Machinery core concepts](https://www.palantir.com/docs/foundry/machinery/core-concepts/)
- [Drawing process containers, states and actions](https://www.palantir.com/docs/foundry/machinery/draw-a-graph/)
- [Process objects and change logs](https://www.palantir.com/docs/foundry/machinery/connect-data/)
- [Foundry Rules objects and optional proposals](https://www.palantir.com/docs/foundry/foundry-rules/object-model/)

Rule version proposals and their approval UI are a possible later addition. They
are not represented as an implemented rule engine here.

## Process settings

The settings icon on a shared process card opens **Edit process and department**
directly. The adjacent placement menu retains reference replacement/removal; it
is separate from editing the canonical process. Adding an Existing process still
opens the process picker.

The process form shows name, summary, department, optional owner and tool choices.
**Additional guidance** is collapsed by default and contains optional purpose,
preparation, exceptions/escalation, controls/evidence, open questions and supporting
notes. Existing values are retained; blank guidance is valid for both discovery
and mapped processes. Stable IDs are retained internally. Trigger configuration
belongs on the diagram. **Tools used** lists existing company tool records and
stores their IDs, rather than accepting arbitrary tool names. Save controls say
**Save**; storage format is not part of the editing flow.

## Inline object and property references

Process text fields support `@` autocomplete: names, summaries, owners, optional
guidance, supporting instructions, state labels, action/subprocess/handoff names,
notes and external-event descriptions. Stored IDs, enum values, dates and other
structured fields retain their exact values. Choose an object or an object-bound
property with the mouse or arrow keys and Enter; Escape closes the picker.
References are atomic inline tags with a type icon and capitalised name, using a
dark fill with light text. Department badges appear only in the selection picker. Undo/redo, plain-text paste and draft restoration are supported.
Read views open the object or its highlighted property; the editable tag stays in
the text field. Existing action `mentions` still render without rewriting evidence.

The field itself stores a standard relative Markdown link to the canonical file:

```markdown
Prepare [Content brief](../../business-map/objects/content-brief.md "object:content-brief")
Check [Content brief · Brief status](../../business-map/objects/content-brief.md "object:content-brief;property:status")
```

The link's optional Markdown title holds the stable object/property identity.
Local properties link to the containing object file; shared properties link to
the shared property definition, retaining the owning object in the title. No
invented heading anchors or duplicated property records are created. Relative
paths are calculated from the owning process/step file. Canonical target paths,
object IDs and property bindings are validated before saving. Related-record
context works in both directions for agents. Arbitrary pasted HTML is not rendered.

## Object context while browsing processes

The sidebar is a rail of sections (Workmaps, then Building blocks, Resources and Intelligence) with a panel for the open section: the Workmaps tree inside a map, or the section's pages (Departments, Objects, Properties, Links and Actions under Building blocks). The panel is hidden on the workspace home, which lists the maps itself; the breadcrumb's panel button shows or hides it. Mapping and the standalone
Automations panel are hidden; their prior content remains available in the code.
Process-specific automation definitions remain part of processes.

Inline references use black tags with a lighter hover background. Action text has
no underline hover. Clicking a reference on a process canvas opens the object in a
modal sized to that canvas; the surrounding interface is blurred and inert. Tabs,
properties and related objects stay in this context. Outside click, Escape, Close
or browser Back dismisses it; the original map stays mounted with its camera and
draft. Browser Forward restores the context within the same session.

The address bar uses the canonical object URL. Copying it, opening it in another
tab or reloading loads the standalone object page. **Open full page** explicitly
leaves the overlay. Background state is transient and never added to the shareable
URL or company definitions.

## The map page

- The map fills the page, edge to edge. There's no page title or top bar.
- Top left: the panel toggle, then the map's path (the title is its last step).
- Top centre: the Map / Details switch.
- Top right: Display, then where the workspace lives (Local or Cloud) and Share.
- Bottom right: area and owner in one panel, automation in its own.
- Add elements from the rail on the left; hover an icon to see what it adds.
- Details slide up over the map as a sheet, leaving the top 150px of the map in view, with the map centred in that strip.
- "Back to map", the switch or a click on the map strip slides the sheet down and puts the map back where it was.

## Details

- What it's for: one line, shown large.
- Inputs and outputs are read from the map, never typed in. Built by [process-io.mjs](../src/features/processes/process-io.mjs).
  - Starts with: the map's object in its first state, from whoever the triggers name ("Who asks", an object change, an outside source, a schedule).
  - Ends with: the object in its end states.
  - Comes from: a Workmap whose trigger is another Workmap finishing, or a hand-off drawn into it on any map.
  - Goes to: Workmaps started by this one finishing, or hand-offs drawn out of it.
- The file's `sipoc` and `trigger` fields are kept but not shown. Change the map to change Inputs and outputs.
- Guidance: Before you begin, Exceptions and Controls, each a list you add lines to.
