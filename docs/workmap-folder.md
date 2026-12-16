# Workmap folder entry files and agent profiles

`AGENTS.md` at a folder's root is its main instruction file: what the folder is, where things live and what to read for each task. `CLAUDE.md` imports it for Claude Code. `WORKMAP.md` is the signpost: one sits in every Workmap folder, and `npx workmap link` writes one into each project linked to it, pointing back to the folder's `AGENTS.md`. Folders made before ADR 0003 have `BUSINESS.md` as their guide, with `AGENTS.md` routing to it; Workmap still reads it. Identity lives in `config.md`; see [folder configuration](workspace-configuration.md). `CONTEXT.md` describes reusable storage rules, not settings.

Workmap defines these conventions (ADR 0003). The starter in `_templates/company-agent/` is the reference copy; the bundled examples in `content/` follow it.

## Agent profile schema

Canonical location: `resources/agents/profiles/<id>.md`. The compiler scans this subfolder only; other notes in `resources/agents/` stay outside it.

Profiles use the standard definition fields (`schema_version`, stable `id`, `kind: agent`, `title`, `summary`, `status`, `owner`, `updated`, `sources`) plus:

- `role`: coordinator or specialist.
- `origin`: user or system; provenance, not permission.
- `group`: optional existing department ID, otherwise company-wide.
- `processes` and `tools`: unique references to definitions in the same folder.
- Markdown body: role instructions, expected inputs, outputs and checks.

Active profiles show as available and require an owner. Draft profiles can be edited and reviewed; archived profiles remain for history. Availability never implies tool access or background execution. Edits in Workmap use the validated, revision-checked save. System-created profiles start as drafts. The template is `_templates/agent-profile.md`.

## Process Mapper and the handbook

The portable handbook lives in each folder at `_shared/workmap/CONTEXT.md`, with the glossary, process rules, mapping workflow and graph schema. Mapping a process is the Workmapper skill's New Workmap (`skills/workmapper/new-workmap/`): in a workspace with no tools yet, the AI first records the tools, skills and agents the owner uses and the things those tools keep; then it asks the owner a few questions, drafts the model and the process with a `clarification.md` beside it, checks it with `workmap check`, then refines it with them in Workmap. The starter's Process Mapper profile only points to it, so an AI reading the folder finds it.
