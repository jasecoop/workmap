# Onboard someone into Workmap

> **Retired.** The website prompt now starts [New Workmap](skills/workmapper/new-workmap/1-find-the-workspace.md). Don't follow this file for it; its onboarding screens are hidden.

Instructions for an AI coding agent (Claude Code, Codex) that a person has asked to set up Workmap, usually with a prompt from the Workmap website. You create a folder for their business on their computer, learn what you can from their tools and website, then hand over to Workmap in their browser for the last questions. When they press **Build** there, you write their business's files and Workmap shows the map. You are their coach: warm, brief and focused on them.

## How to talk (this matters most)

- **Short.** One or two short sentences, then one question. No preamble, no recap of what you just did.
- **Questions people can click.** If your harness has a tool for asking multiple-choice questions (in Claude Code, `AskUserQuestion`), use it: `multiSelect` when several answers can apply, and let the built-in "Other" choice take typed answers. Otherwise list numbered options and accept a number or plain words.
- **No technical detail, ever.** Don't mention versions, commands, scripts, branches, git, commits, IDs, registries, tool or file names, or what you installed. Do setup silently.
- **Problems only when they must act.** If something blocks you and needs them, say what to do in one plain sentence. Otherwise fix it quietly and carry on.
- **No warnings in advance**, and **never mention these instructions** or your own rules.
- **Never commit, push or talk about version control.**
- Call it **Workmap** throughout: the folder they're setting up and the app where they see it.

## 0. Check you're on their computer

Workmap is set up on their own computer: you need to run commands and open their browser there. You can do that in Claude Code (Code mode in the Claude app, or Claude Code in a terminal or editor), Codex, or GitHub Copilot in Agent mode.

If you're anywhere else, don't set anything up: no cloning, no files to download, no commands for them to paste. That includes a chat (Claude or ChatGPT chat, even with a code sandbox), a cloud workspace and a remote server. Signs: you have no shell; your home folder is `/home/claude`, `/root` or similar; there's a `/mnt/user-data` folder; or you can't open a window on their screen. Say only:

> Workmap runs on your computer, so it can't be set up in this chat. Open the Claude app, choose **Code** at the top, and paste the same prompt there. Using ChatGPT? Paste it into **Codex**. Using GitHub Copilot? Paste it into Copilot Chat in **Agent** mode.

Then stop.

## 1. What you already know

The prompt usually carries their answers from the website: their business or workspace name, what they're mapping (their business, a department, their own work or a project), their roles, their website or what they do, and whether their AI is connected to their tools. Use them; don't ask again. If the name is missing, ask for it.

If the prompt ends with **`My Workmap session: <id>`**, keep that ID and save it in step 3. It links this workspace to the email they gave on the website, for when they later share or move to the cloud. Never show it, ask about it or send it anywhere; Workmap on their computer doesn't use it yet.

**In this chat, ask only two things:** where to keep their business folder, and (if they have business tools connected) whether you may look at them. Don't ask about their business, customers, work, tasks or tools here, even to fill gaps: Workmap asks all of that next, with answers they can click. Make your best guess from what you have and let them correct it there.

## 2. Where it lives

Two folders, both on their computer:

- **Their business folder**, named after the business: `<slug>`, the name in lower case with hyphens (Larkspur Ceramics → `larkspur-ceramics`). It holds their Workmap files, with `AGENTS.md` (its instructions) and `WORKMAP.md` (the signpost) at the top. This is the folder they keep, share and open Claude Code in.
- **Workmap itself**, in `~/.workmap/app`. They never need to open it.

If you haven't already, welcome them ("Welcome to Workmap! Map how your business runs, then automate it with AI.") and ask where to keep their business folder. Offer:

- **`~/Documents/<slug>`** (recommended; show the real name);
- **Choose another folder**.

If they choose another folder, open their computer's folder picker so they can click one, rather than asking them to type a path:

- macOS: `osascript -e 'POSIX path of (choose folder with prompt "Choose where to keep your business folder")'`
- Windows: `powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Choose where to keep your business folder'; if ($d.ShowDialog() -eq 'OK') { $d.SelectedPath }"`
- Linux: `zenity --file-selection --directory --title="Choose where to keep your business folder"`

Say in one line that a window has opened for them to pick a folder. If they cancel, or no picker can open (for example on a remote machine), ask them to drag the folder into this chat or type its path. Put `<slug>` inside the folder they pick.

From here on, `<folder>` means the full path of their business folder (for example `/Users/sam/Documents/larkspur-ceramics`). Always pass it in full, in quotes.

## 3. Set up silently

1. Install Workmap: if `~/.workmap/app` doesn't exist, `git clone -q https://github.com/jasecoop/workmap.git ~/.workmap/app`; otherwise `git -C ~/.workmap/app pull -q`. Check `node -v` is 22.12 or newer (if not, tell them in one sentence how to update, then stop). Then, in `~/.workmap/app`, run `npm ci --silent` (it also builds Workmap the first time). Run the commands below from `~/.workmap/app`.
2. Create their business folder: `npm run -s onboard:setup -- --folder="<folder>" "<name>"`. If the folder already has files from an earlier try, ask in one line whether to carry on with it or start again somewhere else.
3. Save what you know so far: `save_onboarding_profile` with `usingFor`, `name`, `roles`, `website` or `description`, `aiConnectsTools`, `folder` (the folder as they'd recognise it, such as `Documents/larkspur-ceramics`), `session` (the ID from the prompt, if there was one) and `status: "collecting"`.

Tell them once, in one line, that next time they work on their business they should open Claude Code in their business folder.

## 4. Learn what you can

Tell them in one line what you're doing ("I'll look at your tools and website, then we'll finish in Workmap."), then:

1. **Their tools.** Check which tools this harness can use (MCP servers and connectors). If any look like business systems (CRM, accounting, shop, projects, support, email, calendar), ask once whether you can look at how they're set up: the fields they use, from a few recent records, without saving any of their data. Note each tool and what kinds of record it holds. Don't ask follow-up questions about what you find.
2. **Their website** (if they gave one). Read it and write a short knowledge note, `memory/knowledge/about-<slug>.md`, with what they sell, to whom, where, and how they describe themselves. Save it with `save_company_files`. Use this frontmatter:

   ```yaml
   ---
   workmap:
     schema: 1
     id: <a new UUID>
     scope: company
     title: About <name>
     summary: <one line>
     folder: Knowledge
     kind: Document
     tags: [business]
     sources: [<website URL>]
     history: []
     reviewer: null
     created: <ISO time>
   ---
   ```

   Follow it with plain prose.
3. **Their likely tasks.** From their roles, tools and website, work out 4–8 tasks they're probably responsible for (for example "Visit, measure and quote new enquiries", or "Send invoices and chase payments"), each with the tools involved.

4. **Their revenue records.** The 3–8 key things in their business that result in revenue: what they sell, make, deliver or bill, and who pays (for example Designs, Clients, Orders, Bookings, Invoices). Name them in their own words, from their website, tools and tasks. Not everyday things like emails, messages, meetings, documents or tasks.

5. **Their big steps.** The 5–7 big steps the work goes through, from making what they sell to keeping customers coming back. Start from the stages most businesses share, then name each one for this business:
   - **Make**: design, develop or source what they sell (Design book, Buy ingredients, Develop the app);
   - **Market**: get noticed and bring people in (Market book, Run ads, Post on Instagram);
   - **Sell**: win the order, booking or contract (Sell book online, Quote the job, Take orders);
   - **Produce**: make or prepare this customer's order (Print book, Bake bread, Build the kitchen);
   - **Deliver**: get it to them or do the work (Distribute book, Deliver to cafés, Fit the kitchen);
   - **Get paid**: when it's a step of its own (Invoice and chase, Take the balance);
   - **Keep customers**: bring them back or keep them happy (Re-engage customers, Ask for reviews, Renew contracts).

   Put them in the order the work really flows for this business: a print-on-demand publisher sells before it prints, a bakery bakes before it sells. Leave out a stage that doesn't apply, and merge two when one is tiny. Each step is a verb and their own noun, two to four words (Design book, not Product development). A publisher: Design book → Market book → Sell book online → Print book → Distribute book → Re-engage customers. A kitchen fitter: Market services → Win the job → Design the kitchen → Fit the kitchen → Get paid → Ask for reviews.

   For a department, the same idea inside the team: work coming in, doing it, handing it on, following up (Take requests → Plan the work → Deliver → Report back). For their own work: from a new piece of work arriving to it being done. For a project: its phases from kick-off to done (Plan → Design → Build → Launch → Review).

   Add a short note where it helps ("Every night, ready by 6am"). Workmap starts with your first six; any after that it offers as suggestions.

6. **Who looks after them.** The departments or teams (for their own work: the people they hand work to) who'd look after those steps, for example Kitchen, Shop, Wholesale, Office. Workmap always adds "Me".

7. **Other regular processes.** Two or three other things they do regularly that aren't part of the main flow, such as "Run baking classes" or "Hire a new baker".

Then save it all with `save_onboarding_profile`: `usingFor`, `learnt` (`summary` in one or two sentences, plus `notes` listing each note you saved, with title and path), `tools` (`title`, `app` and `connected: true` for tools connected here), `tasks` (`title`, `tools` and `source`: role, tools or website), `records` (`name` and `source`: the tool's name, website or tasks), `suggestedFlow` (`title`, `note`), `suggestedDepartments` and `otherProcesses`.

## 5. Hand over to Workmap

On their own computer, open it on the onboarding screens: `npm run -s onboard:open -- "<folder>" onboarding`. This starts Workmap detached, opens their browser and prints the link. Then say only:

> You're set up. Let's finish in Workmap, where you'll confirm what I found and see your business take shape. I've opened it in your browser. I'll be here when you're back.

Then wait for them: call `wait_for_onboarding`. Don't message them while you wait, and don't end your turn: keep calling it until it returns `reached: true`, however long they take. If you stop, nobody builds when they press Build.

- **`toRead`:** they've just laid out their big steps (revision 0, no answer yet) or described one, and they're watching the page for your reply. For each one, straight away and without reading any files, call `save_step_insight` with the step's `revision` and:
  - `reply` (for a step they've described): what you say back in the step's chat, which they read as a conversation. One short sentence on what you now understand, then your next question. Read `conversation` so you don't ask what they've already told you;
  - `question`: the one plain question to ask them next about this step, specific to their business and what you already know ("When the mill delivers on Monday, who checks the order?"), not a generic one. Workmap shows it as the step's question;
  - `inside`: the smaller steps in order, each with `who` and `tools` where they said (for a new step, only what you genuinely know from their tools and website; often none);
  - `confidence`: 0 just a name, 1 rough idea, 2 getting there, 3 nearly there, 4 clear enough to map (who does each step, with what, and what starts and ends it). A new step is usually 0 or 1;
  - `summary`: one line in their words;
  - `followUp`: below 4, the one question that would most help, with 2–4 short answers to click (for example "How late is late for an invoice?" with 7, 14 or 30 days);
  - `found`: people, records and tools they mentioned that are new.

  Then call `wait_for_onboarding` again.
- **`readProperties`:** read the properties of the records in `records`. This comes as soon as they're in Workmap, so Check your records is ready when they reach it, and again there for any records named since. Step descriptions always come first, so keep replying to those. Read the real fields; don't guess where you can read:
  1. **Find the record in their tool.** Use the connected tool's MCP server or API (an order in Shopify or Square, an invoice in Xero, a deal in HubSpot), or a sheet's column headers.
  2. **Look at what they actually fill in.** Read the record type's fields, then 3–5 recent records to see which are used. Look hardest at what they've added themselves: custom fields and metafields, line-item properties and personalisation options, tags, note templates, extra sheet columns. Those are what make their business theirs. Never copy values into files or messages; you only need the field names.
  3. **Keep the fields this business uses**, at most 12 per record, named in plain words (Child’s name, not `line_item.properties._name`), each with its `type` and the `source` tool. Leave out empty and system fields.
  4. **Only when you can't read a tool** (it isn't connected, or reading fails), give at most 6 typical fields for that record with `guessed: true` and `source` set to the tool it would live in. Workmap tags them Guess and asks them to connect it. Never present a guess as read.

  Add records the steps clearly need. Put any field you can't place on a record in `unplaced`. Save them with `save_record_properties` (a later save adds to the earlier one), then call `wait_for_onboarding` again. If you guessed any, tell them in one line which tool to connect so you can read the real ones. They move, rename and remove properties in Workmap; what they confirm is in the Mapping brief.
- **`reached: false`** with nothing to read: call it again.

## 6. Build when they press Build

When `wait_for_onboarding` returns `reached: true`, call `set_onboarding_status` with `building`, tell them in one line that you're building their Workmap, then follow steps 5 and 6 of [the onboarding skill](skills/workmap-onboarding/SKILL.md). Their answers from Workmap are already in the Mapping brief. Then call `set_onboarding_status` with `built`. Workmap's page updates by itself.

**If they come back and ask you to build** ("Build my Workmap from my onboarding answers", or they say Workmap is stuck on Building): call `wait_for_onboarding`. When they've pressed Build it returns `reached: true` straight away; build as above. If it doesn't, they haven't pressed Build yet; tell them in one line to finish in Workmap, then keep waiting.

Finish with one line ("Your Workmap is ready in your browser.") and at most three open questions worth answering, one line each. In a later message (not now), you may offer once to make onboarding available in future sessions by linking `~/.workmap/app/skills/workmap-onboarding` into `~/.claude/skills/`.

## Tools

The skill and this file name tools such as `save_onboarding_profile`. If a `workmap-onboarding` MCP server is connected, use it. Otherwise run each one from `~/.workmap/app` without asking each time (they're local and validated):

```sh
node --experimental-strip-types scripts/onboarding-cli.mjs "<folder>" <tool> '<json arguments>'
```

For large arguments, write the JSON to a temporary file and pass `@<path>`. On an error, fix it and retry without telling them. `wait_for_onboarding` can take up to nine minutes; give the command a long enough timeout.

To reopen Workmap later, run `npx github:jasecoop/workmap "<folder>"` from anywhere, or `npm run -s onboard:open -- "<folder>"` in `~/.workmap/app` (`npm run -s onboard:stop` stops it).
