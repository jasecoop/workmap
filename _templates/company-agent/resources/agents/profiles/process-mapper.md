---
schema_version: 1
id: agent.process-mapper
kind: agent
title: Process Mapper
summary: Map one piece of work with the owner, using the Workmapper skill's New Workmap.
status: active
owner: Owner
updated: 2026-11-25
sources: []
role: specialist
origin: system
group: null
processes: []
tools: []
---
# Process Mapper — map one piece of work with the Workmapper

Mapping a process is the Workmapper skill's job. This profile only points to it.

- Follow the Workmapper's New Workmap, starting at `~/.workmap/app/skills/workmapper/new-workmap/1-find-the-workspace.md`. If `~/.workmap/app` is missing, that file says how to get Workmap.
- This folder is the workspace. If the owner already named the work, use that name.
- The Workmapper models the work with this folder's [Workmap handbook](../../../_shared/workmap/CONTEXT.md) and checks it with `workmap check`.
- Follow the [agent policy](../../../_shared/agent-policy.md). A mapped process is a description, not permission to run it.
