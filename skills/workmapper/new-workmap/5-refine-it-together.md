# Refine it together

Show them the draft, fill its gaps with a few questions, and agree it matches how the work runs.

## 1. Open it in Workmap

- Run `workmap <folder>` in the background. It starts the local server, opens the browser and prints the address; give them the address too.
- Keep it running. The map refreshes when files change.
- Say: "Here's a first draft. I've got a few questions to make it more accurate."

## 2. Find the gaps

Read the draft against everything in [Draft the map](4-draft-the-map.md) and list what it doesn't yet say. Look for:

- **Starts:** only a vague trigger; no `who` or `channels`; a schedule without its time.
- **People:** a step with no `by`, `agent` or `owner`.
- **Choices:** places the work can go two ways that aren't drawn as decisions.
- **Checks:** sign-offs or waits for approval not drawn as review steps.
- **Automation:** steps without `automation`, or where AI could clearly help (`automation_potential`).
- **How:** steps without `instructions`, or an SOP or skill they mentioned but that no step points to.
- **Objects:** what each step reads (`inputs`), actions not yet defined, unknown preconditions.
- **Connections:** handoffs to or from other work, an existing process this should reference, where it sits on the top-level map.
- **Details:** purpose, prerequisites, exceptions, controls, how they know it's finished.
- **Records:** objects with no known tool in Intelligence.

Pick the 5 to 10 gaps that would change the map most.

## 3. Ask the follow-up questions

- One question at a time, about a step they can see on the map.
- Offer choices where you can ("Does Sam or the client approve this?").
- After each answer, write it to the field it belongs in (see [Draft the map](4-draft-the-map.md)), so the map changes in front of them, and add it to `clarification.md`.
- Stop at 10 questions. List anything still unknown in the process's `open_questions`, with who can answer it.

## 4. Review it together

- Ask: "Does this match how the work runs?"
- If not, ask what's wrong and go back to [2. Find the gaps](#2-find-the-gaps).
- If it does, mark the process reviewed and run `workmap check`.
