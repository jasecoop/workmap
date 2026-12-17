# Workmap

A local, file-based map of how work runs: a business, a team, a project, an agent or a skill.

Workmap reads a folder of Markdown files (a [Workmap folder](docs/workmap-folder.md)) and shows its processes, the people, tools and agents those processes use, and where their data lives. You can zoom from the whole map down to one step and the file behind it. Agents follow the files; people read the map.

Workmap has no backend and no accounts. The files are the only store.

## Open a folder

```sh
npx workmap <folder>
```

This opens the map of a Workmap folder in your browser, with no account, keys or database. It watches the folder: when a file changes, the map refreshes, and if a file stops compiling the page says which one while it keeps showing the last valid map. A folder needs only Markdown: Workmap lays out a map that has no saved positions yet. Options: `--port <n>` (default 4747, or the next free port) and `--no-open`.

```sh
npx workmap check <folder>
```

This validates every record, every link between records and the map layout, and prints the first problem it finds.

```sh
npx workmap init <folder> [--name <name>]
```

This starts a new Workmap folder (a workspace) from the starter: `AGENTS.md` (its main instructions), the `WORKMAP.md` signpost, `config.md`, `processes/`, `resources/`, `people/` and the Workmap handbook. The folder may exist only if it's empty; the name defaults to the folder's name. It runs from a checkout of this repository, where the starter lives.

```sh
npx workmap link <project> [--folder <folder>]
```

This lets the AI in another project find your Workmaps. It writes a `WORKMAP.md` into the project saying where the Workmap folder is (default: this folder) and to read its `AGENTS.md` first, adds a line pointing to it in the project's `CLAUDE.md` (`@WORKMAP.md`) and `AGENTS.md` (creating them if missing), and adds the folder to `permissions.additionalDirectories` in `.claude/settings.json` so Claude Code can read it. It is safe to run again: it only changes what's missing or out of date. The workspace home's "Work in another project" does the same.

The package is not published yet (the npm name is still to be decided). From this repository, run `npm run build`, then `node bin/workmap.mjs <folder>`; or `npm pack` and `npx --package=./workmap-0.1.0.tgz workmap <folder>`.

## Develop

Requires Node 22.12+.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5181/. The development server opens the folders registered in [config/companies.json](config/companies.json): two illustrative examples, [footwear-example](content/footwear-example/README.md) and `ferry-yard-footwear`. Switch between them with the company mark at the top of the sidebar, or `?company=<id>`.

Editing a Markdown file in a registered folder rebuilds the map and reloads the page. Invalid files show an error overlay and leave the last valid map in place.

```sh
npm run lint
npm run typecheck
npm test
npm run build   # the app (dist/) and the npx runtime (dist-server/)
```

The runtime behind `npx workmap` is [scripts/server.mjs](scripts/server.mjs): a small Node server for the built app and the same local file API the development server uses, for one folder (`WORKMAP_FOLDER`). It is bundled into `dist-server/` because Node won't strip TypeScript types inside an installed package.

## What it shows

- **Workmaps:** every work map, each map's canvas (states, actions, automations, subprocesses), and its steps. Departments, objects, properties, links and actions sit beneath it. See [process definitions](docs/process-lifecycle.md).
- **Resources:** tools, skills, assets, agents and people, each linked to the processes that use them. A resource file is a plain reference; Workmap never connects to the tool.
- **Intelligence:** sources, which say where each object's records live. Pointers only, never data.
- **The file behind any card:** every card opens its Markdown, with light editing. Saves validate the whole folder first and never overwrite a newer version.
- **Mapping:** an optional guided setup that drafts the map from a brief and evidence, for a person to review and publish. See [Mapping](docs/mapping.md).
- **New Workmap:** the website prompt starts it in Claude Code or Codex. See [New Workmap](skills/workmapper/new-workmap/1-find-the-workspace.md). The older business onboarding ([ONBOARDING.md](ONBOARDING.md)) and its screens are hidden.

## Folder layout

The starter folder in [_templates/company-agent](_templates/company-agent/) is the current layout: `processes/`, `resources/`, `people/`, `intelligence/`, and entry files (`AGENTS.md`, the main instructions; `CLAUDE.md`, which imports it; and `WORKMAP.md`, the signpost). Identity lives in `config.md`. See [folder configuration](docs/workspace-configuration.md).

## Workmap Cloud

Workmap Cloud is the hosted, paid version: this same app plus share links, teams, Activity (what ran, and what failed) and approvals across a team. Those features plug into named slots in [src/extensions](src/extensions/). This free version has none, so each slot shows a small "Available in Workmap Cloud" link. The free version never depends on paid code.

## Contributing

This repository is a read-only copy of the free Workmap core, published automatically from Workmap's private source on every change. Pull requests here can't be merged directly. Open an issue instead; accepted fixes are made in the source and arrive here with the next update.

## Licence

[Functional Source License 1.1, ALv2 Future License](LICENSE.md) (FSL-1.1-ALv2). You can use, change and share Workmap for any purpose except offering a competing product. Each version becomes Apache 2.0 two years after its release.
