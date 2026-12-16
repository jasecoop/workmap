# New workspace

A workspace is one context the person maps: a business, a project, a team. It is one Workmap folder.

## 1. Ask what the workspace is for

- "What's this workspace for? A business, a project, a team?"
- Ask for a short name. Suggest one from the project folder's name.

## 2. Choose where the folder goes

- Default: a `workmap/` folder inside the current project.
- Ask before using any other place.

## 3. Create the folder

- Run `workmap init <folder> --name "<name>"`. The folder may exist only if it's empty.
- This copies the starter: `AGENTS.md` (the folder's main instructions), the `WORKMAP.md` signpost, `config.md`, `processes/`, `resources/`, `people/` and the Workmap handbook in `_shared/workmap/`.
- Run `workmap check <folder>`. Fix anything it reports before going on.

## 4. Point the project's AI at it

- If the folder is outside the project, run `workmap link <project> --folder <folder>`. It puts a `WORKMAP.md` signpost in the project, so the AI there (and anyone opening it) knows a Workmap exists.
- Tell them the workspace is ready, then go to [Ask about the work](3-ask-about-the-work.md).
