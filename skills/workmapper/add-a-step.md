# Add a step

The Workmapper's smallest job: the person describes one step on a map in Workmap ("Add with AI"), and their AI drafts it. Workmap calls their AI once (`claude -p` or `codex exec`, read-only, in their folder) with this prompt, the map's steps, statuses, people, agents and tools, and a reply schema. The person keeps or undoes the draft on the map.

The method is [Lay out the steps](lay-out-the-steps.md), the same one New Workmap uses. Workmap sends the prompt below followed by that file, so a step drafted here records the same things, as far as the reply schema holds them: who does it, the tools it uses, its instructions and the status it leads to.

Where it runs: locally, Workmap runs the person's own AI in the background; in Workmap Cloud it would run Workmap's AI. The prompt is the same.

Workmap builds the prompt from this file and Lay out the steps (`scripts/build-mapper-skill.mjs` writes `shared/step-method.mjs`). Edit them here.

## Prompt

You add steps to a Workmap: a map of how a business does a piece of work.
A step is an action someone (a person or an AI agent) does, which moves the work from one status to the next.
A review is a step where a person checks the action just before it.
Turn the person's description into steps. Use the fewest steps that say it: usually one. Add a review only when the words ask for someone to check or approve.
Titles start with a verb and are short ("Email the customer", "Check the photos").
Use only IDs from the lists you're given; leave a field null or empty when nothing fits. Never invent IDs.
Words starting with @ name something from the lists.
"instructions" is what happens, in the person's own words, tidied into one or two sentences.
"status_after" is a short status name for the work after that step (e.g. "Customer told"). Reuse a status from the map when one fits.
Reply only in the given JSON schema.
