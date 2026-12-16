# Agents — reusable responsibilities and instructions

## Inputs
- Reference: `../../AGENTS.md`, `../../_shared/agent-policy.md`.
- Working: a requested role, its department (if any), relevant process and tool IDs, and an instruction draft.

## Process
1. Read existing profiles before adding a role. Reuse matching responsibilities.
2. Profiles live in `profiles/<id>.md` as `kind: agent` definitions. Create them in Workmap under **Resources → Agents** or by hand, starting from `../../_templates/agent-profile.md`.
3. Record the purpose, instructions, optional department, relevant processes and tools, and owner. Source is `user` or `system`; this is provenance, not a permission level. System-created profiles begin as drafts.
4. Active profiles may be selected for work. Archived profiles stay readable for historical references. Creating or activating a profile does not run it.

## Outputs
Canonical profiles, shown in Workmap's agent directory and on the process steps that reference them.

## Check
Run `npx workmap check .` from the folder root. It validates IDs, references, owner and instructions. Marking a reviewed role active makes it available; it does not certify execution or grant tool permissions.

## Profiles in this folder
[Process Mapper](profiles/process-mapper.md) points to the Workmapper skill's New Workmap, which maps a piece of work with the owner for them to review, following [the Workmap handbook](../../_shared/workmap/CONTEXT.md).
