# Folder configuration

A Workmap folder keeps reusable instructions, its identity and its records apart.

## Where values live

- `config.md` at the folder root is the identity file. Required YAML fields are `id` and `title`. Its body and linked documents hold that workspace's context. Older folders use `company.md`; Workmap reads either.
- `CONFIGURATION.md` at the folder root explains the contract. The reusable version is in `_templates/company-agent/CONFIGURATION.md`.
- `AGENTS.md`, `CLAUDE.md`, `BUSINESS.md`, folder `CONTEXT.md` files and agent profiles describe how to work. They read values from configuration; they never contain business or project names, usernames, brand names or paths.
- `config/companies.json` in this application is the development registry: stable IDs mapped to folders relative to the JSON file. It lists only the bundled examples. `npx workmap <folder>` opens one folder without it.

## Example identity configuration

```yaml
---
id: your-company
title: Your company name
layout_version: 2
settings:
  owner: null
  brand_name: null
  locale: null
  timezone: null
  user_profile: null
  brand_guidelines: null
  application_root: null
---
```

Workmap uses `id` and `title`. Optional settings are agent-readable context, not application controls. References are relative to the folder root. An absent brand, user or owner must not default to the developer or an example. Private preferences stay outside shared files.

## Starting a folder

The starter in `_templates/company-agent/` is the current layout. Supply the folder's identity in `config.md`, then copy in the starter instructions; `scripts/setup-agent.mjs` does this and never overwrites existing files. Run `npx workmap check .` from the folder to validate it.

## Folder layout version 2

- `processes/`: process folders and `departments/`, `objects/`, `properties/`, `links/`, `actions/`.
- `resources/`: `tools/`, `skills/`, `assets/`, `agents/`. Agent definitions use `agents/profiles/`; skills and assets keep supporting files in child folders beside their definitions.
- `people/`: team definitions.
- `intelligence/sources/`: where each object's records live.
- `_shared/`, `_templates/`: reusable rules and templates.
- `.workmap/`: Workmap's derived files, layout, Mapping session and onboarding profile. Never edit by hand. A folder made before Workmap was renamed may have `.control-station/` instead; Workmap still reads it and writes new files to `.workmap/`.

`layout_version: 2` in config selects these paths. Older folders still read `company.md` and their original folders (`business-map/`, `tools/`). Changing the version requires moving existing files and repairing references first. Stable IDs and YAML kinds do not change.

The compiler recursively scans processes, people and agent profiles, but reads resource definitions only directly inside each resource-type folder. Reserved navigation files (`README.md`, `CONTEXT.md`, `AGENTS.md`, `_index.md`) are skipped.
