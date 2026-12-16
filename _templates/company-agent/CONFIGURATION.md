# Configuration and reusable instructions

## One source for each kind of information

| File | Responsibility |
|---|---|
| `config.md` | This workspace's identity and settings. Required YAML fields: `id` (stable registry key) and `title` (display name). Its body holds workspace-specific context and source evidence. |
| `AGENTS.md`, `CLAUDE.md`, `WORKMAP.md` | Reusable entry instructions (`AGENTS.md`), the Claude Code import of it and the Workmap signpost. Read identity from `config.md`; never embed a particular business, project, customer, brand or user's name. |
| `CONTEXT.md` and folder contracts | Reusable storage, input/output and workflow rules. They are not identity configuration. |
| `resources/agents/profiles/` | Reusable responsibilities. Use role labels such as “Owner”; resolve the actual person from configuration and selected People records. |
| Records | Actual facts, processes, people, brand guidance and evidence. These may contain real names. |

`CLAUDE.md` imports `AGENTS.md`; it must not maintain a second set of identity values or instructions.

## Workspace settings

Read `config.md` before any task. Its `id` is a persistent identifier, not a display label: do not change it when the workspace is renamed. Change `title` for the displayed name. Keep the registry key equal to `id`.

Optional `settings` may hold `owner`, `brand_name`, `locale`, `timezone`, `user_profile`, `brand_guidelines` and `application_root`. Reference paths are relative to the folder root. A user profile must be explicitly selected and within the current authorised scope; never infer the current user from the owner, directory name or sample data. Store private preferences outside shared workspace files; a reference does not grant access.

The runtime currently consumes `id` and `title` for identity. Optional settings and the Markdown body are context for the agent; they do not configure authentication, grant authority, change application locale or interpolate templates. Missing settings stay unknown; use the current request or ask only when the task needs them. Do not populate a new installation with another workspace's values.

Workspace-specific services, strategy, library inventories and migration history belong in `config.md` or linked source records, not reusable instructions. Keep secrets out of all these files.

## Opening the folder

Run `npx workmap .` from this folder to open its map. Workmap reads `config.md` for the name shown. Setup copies missing instructions into a folder; it never overwrites existing configuration or turns an example into live records. Updating these instructions does not require renaming folders or IDs.
