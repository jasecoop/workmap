# New Workmap — start here

The person wants to map a piece of work. You find where it goes, map it with them, and open it in Workmap so they can see it. Six stages, one file each:

1. **Find the workspace** (this file): check you can run Workmap, then find the Workmap folder.
2. **[New workspace](2-new-workspace.md)**, only when there isn't one: set up the folder.
3. **[Check ontology](3-check-ontology.md)**, when the workspace has no tools yet: the tools, skills and agents they use, what each is for, and the things those tools keep.
4. **[Ask about the work](4-ask-about-the-work.md)**: name it, then a short quiz in their own words.
5. **[Draft the map](5-draft-the-map.md)**: turn the answers into objects, actions and a full process, and check it.
6. **[Refine it together](6-refine-it-together.md)**: open the map, ask 5 to 10 questions on the gaps, agree it's right.

- Talk in plain English, one question at a time.
- Never write outside the project folder without asking, except Workmap itself in `~/.workmap/app`.
- In these files, `workmap` means `node ~/.workmap/app/bin/workmap.mjs`. Run it that way.

## The prompt

The website's prompt is "Help me map my … with Workmap. Clone github.com/jasecoop/workmap, then start a new Workmap for my …"; the repository's `AGENTS.md` sends it here. Clone it to `~/.workmap/app` (below), not into their project. The longer form, for pasting in Claude Code or Codex opened in their project:

> Make me a new Workmap for this project. Get Workmap from https://github.com/jasecoop/workmap: clone it to ~/.workmap/app, or pull it if it's already there. Then follow skills/workmapper/new-workmap/1-find-the-workspace.md in it.

With the Workmapper skill installed, "Make me a new Workmap" or "Map this process" is enough.

## 1. Check you can run Workmap

Workmap runs on the person's computer. You need to run commands there.

- Works in Claude Code or Codex, in a terminal or the desktop app.
- If you can't run commands (a chat window, a cloud sandbox), say: "Workmap runs on your computer. Open this project in Claude Code or Codex and paste the prompt again." Then stop.
- Check Node.js 22.12 or later is installed (`node -v`). If not, tell them in one sentence how to update, and stop.

## 2. Get Workmap

- If `~/.workmap/app` doesn't exist, `git clone -q https://github.com/jasecoop/workmap.git ~/.workmap/app`. Otherwise `git -C ~/.workmap/app pull -q`.
- Then always run `npm ci --silent` in `~/.workmap/app`. It installs Workmap and builds it when the build is missing or from an older version, so an earlier install never shows an old Workmap.
- If a Workmap from `~/.workmap/app` is already running, stop it before opening the map, so the new build is the one they see.
- Do this quietly: say "Getting Workmap ready" once, not each command.

## 3. Look for a Workmap folder

Search the current project folder, two levels deep, for a `WORKMAP.md`. It's the signpost every Workmap folder carries, and that `workmap link` writes into linked projects.

- A `WORKMAP.md` next to `AGENTS.md` and `processes/` is a Workmap folder itself. A folder made before signposts existed has `config.md` and `processes/` next to `AGENTS.md` and no `WORKMAP.md`: it's a Workmap folder too.
- Any other `WORKMAP.md` points to a Workmap folder elsewhere. Follow it.
- Then read that folder's `AGENTS.md`: it's the folder's main instructions.

Then:

- **One found**: use it. Tell them its name and go to [Check ontology](3-check-ontology.md). It moves straight on if the workspace already has tools.
- **More than one**: list them by name and ask which one.
- **None**: this is a new workspace. Go to [New workspace](2-new-workspace.md).
