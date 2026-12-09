# Configuration and reusable instructions

## One source for each kind of information

| File | Responsibility |
|---|---|
| `config.md` | This workspace's company identity and settings. Required YAML fields: `id` (stable registry key) and `title` (display name). Its body holds company-specific context and source evidence. |
| `AGENTS.md`, `CLAUDE.md`, `BUSINESS.md` | Reusable entry and routing instructions. Read identity from `config.md`; never embed a particular company, customer, brand or user's name. |
| `CONTEXT.md` and folder contracts | Reusable storage, input/output and workflow rules. They are not company identity configuration. |
| `resources/agents/profiles/` | Reusable responsibilities. Use role labels such as “Company owner”; resolve the actual person or company from configuration and selected People records. |
| Business records | Actual business facts, processes, people, brand guidance and evidence. These may contain real names. |

`CLAUDE.md` imports `AGENTS.md`; it must not maintain a second set of identity values or instructions.

## Company settings

Read `config.md` before business work. Its `id` is a persistent identifier, not a display label: do not change it when the business is renamed. Change `title` for the displayed company name. Keep the registry key equal to `id`.

Optional `settings` may hold `owner`, `brand_name`, `locale`, `timezone`, `user_profile`, `brand_guidelines` and `application_root`. Reference paths are relative to the company root. A user profile must be explicitly selected and within the current authorised scope; never infer the current user from the company owner, directory name or sample data. Store private preferences outside shared company files; a reference does not grant access.

The runtime currently consumes `id` and `title` for identity. Optional settings and the Markdown body are context for the agent; they do not configure authentication, grant authority, change application locale or interpolate templates. Missing settings stay unknown; use the current request or ask only when the task needs them. Do not populate a new installation with another company's values.

Company-specific services, strategy, library inventories and migration history belong in `config.md` or linked source records, not reusable instructions. Keep secrets out of all these files.

## Opening the folder

Run `npx workmap .` from this folder to open its map. Workmap reads `config.md` for the name shown. Setup copies missing instructions into a folder; it never overwrites existing configuration or turns an example into a live business. Updating these instructions does not require renaming folders or IDs.
