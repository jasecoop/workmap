# Business.md — how this business runs, as linked Markdown

Identity and settings come from [config.md](config.md); [CONFIGURATION.md](CONFIGURATION.md) defines the separation. Keep this file reusable: business, user and brand values belong in configuration or linked records, not in these instructions.

Processes are the core. Each process describes how a piece of work moves towards an outcome, step by step. Steps reference the people, tools and agents that do the work, and the objects they work on. Intelligence says where each object's real records live. Nothing here is live business data, and nothing here grants permission to act.

| Area | Home | What belongs there |
|---|---|---|
| Processes | `processes/<id>/process.md` | Reusable instructions, steps, states, actions, automations and subprocesses. |
| Objects and relationships | `processes/objects/`, `processes/links/`, `processes/properties/`, `processes/actions/` | The business entities processes work on, and how they relate. |
| Departments | `processes/departments/` | Who is responsible for which processes. |
| Tools, skills and assets | `resources/tools/`, `resources/skills/`, `resources/assets/` | What the business uses. A tool file is a reference, not a credential or a connection. |
| Agents | [Agent shelf](resources/agents/CONTEXT.md) | Reusable instructions for AI roles. |
| People | `people/` | Who works here and what they are responsible for. |
| Data sources | [Intelligence](intelligence/README.md) | Where each object's real records live, and what AI reads there. Pointers only, never data. |

Create a resource file when a process first mentions it, not up front.

Start from the [identity](config.md), follow the [folder contract](CONTEXT.md), and respect the [agent policy](_shared/agent-policy.md). Load only the files the task needs.

Workmap is a visual map of this folder: it shows the processes, who and what they use, and where their data lives. The files work without it. Read the [system handbook](_shared/business-md/CONTEXT.md) for the glossary, process rules and mapping workflow. To document a repeatable task, use the [Process Mapper](resources/agents/profiles/process-mapper.md).
