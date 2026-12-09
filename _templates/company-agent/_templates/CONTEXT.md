# Templates — start a new record

## Inputs
Reference: `../_shared/agent-policy.md`.

## Process
Copy the matching template to its home, give it a stable ID and fill it in. `agent-profile.md` starts an agent in `resources/agents/profiles/`; `process-clarification.md` holds the questions the Process Mapper asks before it drafts a process. Keep templates free of business-specific values.

## Outputs
A new record in its home folder.

## Check
`npx workmap check .` rejects invalid IDs, duplicate IDs and links to records that don't exist.
