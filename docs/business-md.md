# Business.md entry files and agent profiles

`BUSINESS.md` is the guide at a folder's root. `AGENTS.md` is a small router to it for AI tools that look for that name; `CLAUDE.md` imports `AGENTS.md`. Identity lives in `config.md`; see [folder configuration](workspace-configuration.md). `CONTEXT.md` describes reusable storage rules, not settings.

The Business.md conventions themselves (folders, frontmatter fields, the solo and company versions) belong in their own versioned spec. Workmap reads them; it does not define them.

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

The portable handbook lives in each folder at `_shared/business-md/CONTEXT.md`, with the glossary, process rules, mapping workflow and graph schema. The starter includes the Process Mapper profile: an AI reading the folder interviews the owner, writes a draft process with a `clarification.md` beside it, validates with `npx workmap check .`, and asks the owner to review the map in Workmap.
