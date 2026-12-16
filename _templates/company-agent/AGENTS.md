# Workmap folder — start here

This folder is a Workmap folder: how a piece of work runs (a business, a team, a project, an agent or a skill), as linked Markdown files. This file is the main instruction for any AI working here. Read [config.md](config.md) for the workspace's identity and [CONFIGURATION.md](CONFIGURATION.md) for settings and scope. Keep this file generic: names of the business or project, users and brands belong in configuration and records, not here.

Processes are the core. Each process describes how a piece of work moves towards an outcome, step by step. Steps reference the people, tools and agents that do the work, and the objects they work on. Intelligence says where each object's real records live. Nothing here is live data, and nothing here grants permission to act.

## Where things live

| Area | Home | What belongs there |
|---|---|---|
| Processes | `processes/<id>/process.md` | Reusable instructions, steps, states, actions, automations and subprocesses. |
| Objects and relationships | `processes/objects/`, `processes/links/`, `processes/properties/`, `processes/actions/` | The things processes work on, and how they relate. |
| Areas | `processes/departments/` | Who is responsible for which processes: a department in a business, a team or stage elsewhere. |
| Tools, skills and assets | `resources/tools/`, `resources/skills/`, `resources/assets/` | What the work uses. A tool file is a reference, not a credential or a connection. |
| Agents | [Agent shelf](resources/agents/CONTEXT.md) | Reusable instructions for AI roles. |
| People | `people/` | Who is involved and what they are responsible for. |
| Data sources | [Intelligence](intelligence/README.md) | Where each object's real records live, and what AI reads there. Pointers only, never data. |

Create a resource file when a process first mentions it, not up front.

## What to read next

| Task | Read next |
|---|---|
| Understand what this folder maps | [Identity](config.md), then the [folder contract](CONTEXT.md) |
| Find a process, tool, person, agent or object | The matching folder above; follow links from there |
| Find data or answer a question from the tools the work uses | [Intelligence](intelligence/README.md), then the object's file in `intelligence/sources/`, then that tool's MCP server |
| Map a new process or update one | The Workmapper skill's New Workmap, via the [Process Mapper](resources/agents/profiles/process-mapper.md) |
| Understand authority, evidence and limits | [Agent policy](_shared/agent-policy.md) |
| Check that the files are valid | Run `npx workmap check .` from this folder |

Read this file, the selected instructions and only the linked files needed for the task. Do not load the whole folder.

Workmap is a visual map of this folder: it shows the processes, who and what they use, and where their data lives. The files work without it. `WORKMAP.md` beside this file is the signpost that marks this as a Workmap folder; projects linked to it carry the same signpost.
