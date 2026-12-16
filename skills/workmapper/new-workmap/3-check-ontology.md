# Check ontology

Record the tools, skills and agents this work uses, and what each is for. Those answers are the first objects in the workspace. Next: [Ask about the work](4-ask-about-the-work.md).

Do this when the workspace has nothing in `resources/tools/` and no agents of their own in `resources/agents/profiles/` (the starter's Process Mapper doesn't count). That's every new workspace. Otherwise skip to [Ask about the work](4-ask-about-the-work.md).

## 1. Look at what you can see

Read only. Don't call any of these tools, and don't open anything that holds secrets.

- **Tools:** the MCP servers connected to you, and the project's `.mcp.json`.
- **Skills:** the skills you have: the project's `.claude/skills/` and `.agents/skills/`, `~/.claude/skills/`, and skills from plugins.
- **Agents:** the project's `.claude/agents/`, and roles named in its `AGENTS.md` or `CLAUDE.md`.
- **Hints in the project:** apps named in `README.md`, `AGENTS.md` or `CLAUDE.md`, and SDKs in package files (`stripe`, `@hubspot/api-client`). From `.env` files, read only the variable names, never the values.
- Leave out the tools you use to do the job (file reading, shell, web search) and Workmap itself.
- List names only. Keep paths and details to yourself until you write the files.

## 2. Ask which ones they use

- Show one short list, grouped as Tools, Skills and Agents, with a few words on where you saw each.
- Ask: "I can see these connected to me or mentioned in this project. Which do you use for <workspace name>?"
- Then: "Anything else you use for it that isn't here? A spreadsheet, an app, a person's SOP?"
- If you found nothing, ask only the second question.
- If they say none, go on to [Ask about the work](4-ask-about-the-work.md).

## 3. Ask what each one is for

One at a time, for each one they use:

- "What do you use <Shopify> for here?"
- Keep their words. Don't correct or expand them.
- If an answer names the records it keeps (orders, customers, invoices), note them for step 5.

## 4. Record them

- **Tool:** `resources/tools/<id>.md`, with `kind: tool` and `resource_type: tool`. The `title` is the app's usual name; Workmap finds its logo from it. `summary` is their answer. Add `url` for a public app.
- **Skill:** the same, with `resource_type: skill`. In the body, give the skill's path. Don't copy it.
- **Agent:** `resources/agents/profiles/<id>.md`, with `kind: agent` and `id: agent.<id>`, as in `_templates/agent-profile.md`. Its summary is their answer. In the body, give the path to its original file. Don't copy it.
- Use short IDs from the name: `shopify`, `google-sheets`. Reuse a file that already exists.
- Use `status: draft` and today's date in `updated`.

## 5. Start the objects

The records a tool keeps are things the work changes. Map them now.

- For each tool that keeps records, propose the things it holds, in one line each, using their words: "Shopify keeps your Orders, Customers and Products."
- Confirm them all in one question. Leave out anything they don't recognise or don't use.
- Don't propose objects for tools that only pass messages (email, chat), unless they keep a record there, such as a support ticket.
- Each thing belongs to an area of the work (`group`). Reuse an area in `processes/departments/`. If there isn't a fitting one, propose one from what they said (Shopify orders → Sales), and confirm it in the same question. A new area is `processes/departments/<id>.md`, with `kind: group`, a one-line `summary`, and a hex `color` and light `tint` (for example `"#4f7fa8"` and `"#eef4fa"`).
- For each confirmed thing:
  - Write `processes/objects/<id>.md`, with `kind: object`, its `group`, a one-line `summary`, and one identifying property in `properties` (`id`, `title`, `type: text`, `required: true`, `primary_key: true`). Add other properties later, when a process needs them.
  - Write `intelligence/sources/<object-id>.md`, with `primary.tool` and `primary.reads` as they named it (for example `shopify` / `Orders`).
- If two tools keep the same thing, ask which one holds the real record. That one is `primary`, and the other goes under `also`.
- Run `workmap check` and fix anything it reports.

## 6. Carry it forward

- Tell them what you recorded in one or two lines: "Workspace now knows 4 tools, 1 skill and 5 things you work with."
- In [Ask about the work](4-ask-about-the-work.md) and [Draft the map](5-draft-the-map.md), reuse these tools and objects by their IDs. Don't ask about them again.
