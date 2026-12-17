# Workmap — agent entry

Workmap is a local, file-based map of a Workmap folder: Markdown files describing how a piece of work runs. This repository is the app. Keep these instructions independent of any business, brand or user.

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
| "Start a new Workmap for my …" or "map my …" (the prompt from the website), or set someone up with Workmap | [New Workmap](skills/workmapper/new-workmap/1-find-the-workspace.md) |
| Inspect the starter folder's agent instructions | [Starter](_templates/company-agent/AGENTS.md) |

Checks before finishing: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## UI components (Kokonut UI)

- The `@kokonutui` shadcn registry is set up in `components.json`. Before building an animated or interactive component from scratch, check https://kokonutui.com/llms.txt (any docs page is Markdown with `.md` added to its URL).
- Install with the shadcn CLI, never by pasting code: `npx shadcn@latest add @kokonutui/<name>`. It writes `src/components/kokonutui/<name>.tsx` and installs dependencies.
- Installed components are project code: restyle them to Workmap's tokens and edit them in place rather than wrapping them.
