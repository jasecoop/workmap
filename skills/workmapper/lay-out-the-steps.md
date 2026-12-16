# Lay out the steps

How the Workmapper records a step. Shared by New Workmap (Draft the map, step 6) and Add a step, so a step drafted either way records the same things. Record only what the person said; leave the rest empty.

## 1. Name the action

- A title that starts with a verb, under 8 words: "Email the customer", "Check the photos".
- The change it makes: the stage it moves the work from, and the stage after. Reuse a stage the map already has when one fits; a new one is short ("Customer told").
- Use the fewest steps that say it, usually one per change.

## 2. Say who does it

- `by`: the person or area who does it.
- Or `agent` when an AI agent does it, or `ai` for a skill or AI app without an agent.
- `owner`: who answers for it, when that's someone else.

## 3. Add tools and what it reads

- `tools`: the tool records it uses. Create a tool, person or agent file the first time one appears.
- `inputs`: the objects it reads besides the one it moves.

## 4. Say how it's done

- `instructions`: what happens, in the person's own words, tidied into a few short lines.
- If they follow an SOP, skill or document, point `file` at it (a `#Heading` for one section) and write its `summary` instead.

## 5. Set the automation

- `automation` today: `manual`, `assisted` (a person, with AI's help) or `automated`.
- `automation_potential` where it could clearly go further. This drives the map's automation score.

## 6. Draw choices and checks

- **Choices:** a decision at the stage where the work can go more than one way, with `question`, `answers`, `decided_by`, `who` and `from` (what the answer is worked out from). Each path is a step with `when`; mark the usual one `default`. A step that may not happen at all is `optional`.
- **Checks:** a sign-off is a review step of its own, straight after the action it checks: `after`, `review` (`via`, `where`, `checks`, what approved and changes needed look like) and who reviews. Changes needed goes back to the action. Add one only when they say someone checks or approves.
- **Rework** goes back to an earlier stage, never a loop on itself.
