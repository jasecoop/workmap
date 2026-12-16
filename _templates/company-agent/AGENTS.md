# Workmap folder — agent entry

This folder describes how a piece of work runs (a business, a team, a project, an agent or a skill), as linked Markdown files. Read [config.md](config.md) for its identity and [CONFIGURATION.md](CONFIGURATION.md) for settings and scope. Keep this entry generic: names belong in configuration and records, not in these instructions.

Start every task with [BUSINESS.md](BUSINESS.md).

| Task | Read next |
|---|---|
| Understand what this folder maps | [Identity](config.md), then the [folder contract](CONTEXT.md) |
| Find a process, tool, person, agent or object | The matching folder: `processes/`, `resources/`, `people/`; follow links from there |
| Find data or answer a question from the tools the work uses | [Intelligence](intelligence/README.md), then the object's file in `intelligence/sources/`, then that tool's MCP server |
| Map a new process or update one | [Process Mapper](resources/agents/profiles/process-mapper.md) |
| Understand authority, evidence and limits | [Agent policy](_shared/agent-policy.md) |
| Check that the files are valid | Run `npx workmap check .` from this folder |

Read this file, the selected instructions and only the linked files needed for the task. Do not load the whole folder.
