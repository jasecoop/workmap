# Workmap — agent entry

Workmap is a local, file-based map of a Business.md folder. This repository is the app. Keep these instructions independent of any business, brand or user.

## Scope

- Files on disk are the only store: no backend, accounts or app connections. Tools are named and shown with their logos; Workmap never connects to them.
- Start with the [README](README.md), then the relevant code and docs.
- Use the bundled examples in `content/`, or temporary copies, for anything that writes files. Never test against a real business's folder.
- When a convention that agents follow changes (a folder, a frontmatter field, a check), update the starter in `_templates/company-agent/` and the examples in `content/` together.
- Paid features plug into the slots in `src/extensions/`. Never import code from a `cloud` folder; the `workmap/no-cloud-imports` lint rule blocks it.

| Task | Start here |
|---|---|
| Develop or run the application | [README](README.md) |
| Understand the folder layout and identity | [Folder configuration](docs/workspace-configuration.md) |
| Understand process definitions and the canvas | [Process definitions](docs/process-lifecycle.md) |
| Understand guided setup | [Mapping](docs/mapping.md) |
| Set someone up with Workmap | [Onboarding](ONBOARDING.md) |
| Inspect the starter folder's agent instructions | [Starter](_templates/company-agent/AGENTS.md) |

Checks before finishing: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
