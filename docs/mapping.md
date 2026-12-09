# Mapping

Mapping (formerly Mapping) is an optional company-scoped wizard at `#/business-map/mapper`. Users agree an ontology before creating Markdown. Selecting a company, connecting an app or uploading a file does not start analysis. An explicit **Prepare mapping run** creates a versioned brief; the user then sends it to their AI client. **Publish Markdown & Business Map** is a separate review action.

Onboarding (`#/onboarding`) can fill the brief. Its confirmed findings (records, the links marked right, and up to 10 competency questions) are saved with `operation=save`. An existing brief is merged into, never overwritten: the business text is appended under "From onboarding:", the existing purpose is kept, and questions are added without duplicates up to 10. A revision conflict is re-read and retried once. While an unpublished run or draft exists, onboarding leaves the brief alone, because saving would discard that draft. See `src/features/onboarding/onboarding-brief.ts`.

## Assessment

[Palantir's best practices](https://www.palantir.com/docs/foundry/ontology/ontology-best-practices) supply the modeling method: business reality before source schemas, curated properties, semantic links, a canonical concept per meaning, composition and task-based validation. The high-level map contains 1–20 primary concepts (often 10–20); supporting entities remain in Objects. The number is a usability limit, not a reason to invent concepts.

[Agent2kb](https://agent2kb.com/#faq) supplies the evidence layer. Its cited Markdown wiki, per-project KB isolation and MCP search/read tools fit this application. It is not the accepted ontology store or an operational action runner. Its documented MCP API supports `kb_info`, `search`, `read_page`, `list_recent`, optional `ask` and optional `ingest_url`. It does **not** expose local-file upload or compilation over MCP. The wizard therefore accepts UTF-8 Markdown/text/CSV/JSON directly; users compile other formats in a configured agent2kb deployment and select its connected read tools. It does not deploy that service or silently transmit uploads to it. It is pre-1.0 alpha, AGPL-3.0-only, with a commercial licensing option; assess an upstream version before bundling it.

[NVIDIA Auto Ontology](https://github.com/NVIDIA/auto-ontology) can accelerate SQL catalog discovery, concept/column mappings, joins, metrics and analytical competency checks. Its reviewed README describes database-driven semantic compilation and text-to-SQL, with a separate Python/Next.js/Postgres deployment. It cannot replace business discovery, action design, IA or operator review. It is an optional future evidence source, not a dependency of this feature. No upstream code was copied.

The supplied videos were identified as *Ontology Governance | Building a Robust Ontology* (Palantir) and *Build with Us | Deep Dive: Your first Ontology* (Ontologize). Video metadata was checked; transcripts were not reviewed. Sources and exact integration boundaries are maintained in [the skill reference](../skills/business-mapper/references/integrations.md).

## Agent skill and contract

The maintained skill is [skills/business-mapper/SKILL.md](../skills/business-mapper/SKILL.md). Install it in a calling harness's skill directory or use the complete method embedded in the agent packet. `node scripts/build-mapper-skill.mjs` generates the copy served to MCP clients; dev/build run it automatically. [shared/business-mapper.ts](../shared/business-mapper.ts) defines the JSON Schema and semantic checks. The packet includes the schema, method, selected sources, existing definitions, company, run ID and revision.

The agent models objects, property types/identity/source mappings, directed relationships/cardinality, actions/preconditions/effects/permissions, business owners, access policies, evidence, workflow walkthroughs, competency answers and IA. File evidence excerpts must match the submitted source; external MCP citations require human verification. Every brief question needs a walkthrough. Blocking questions prevent publication. No runtime action execution, automatic entity hydration, live operational records or interface inheritance is created.

Many-to-many relationships need a supporting junction object with two scalar links, matching the current compiler. The UI is a schema-level digital twin definition, not a claim that operational systems are synchronized. Source mappings and logical identity policies remain reviewable proposals until implemented.

## Onboarding from your own AI harness

Instead of the web quiz, a person can onboard in their own Claude Code or Codex session. The agent can see the MCP servers they have connected there (CRM, accounting, projects), which Workmap can't. Here the Mapping brief is the agent's brief for building the workspace, not a screen the person works through.

The agent works through these steps:
1. It reads the structure of their tools, then asks only what the tools can't answer.
2. It confirms a summary with the person and saves the brief.
3. It drafts the ontology with this method.
4. It publishes, which writes the departments, objects, properties, links and actions.
5. It writes the processes (with lifecycle graphs bound to the published actions), a company map that connects them, and people and tool records.
6. It hands back a link to Processes → Map.

Everything starts as a draft the person can change in Workmap.

- **Skill:** [`skills/workmap-onboarding/SKILL.md`](../skills/workmap-onboarding/SKILL.md) holds the discovery script (value flow, a typical job, who does each step, where each record lives, the usual exception, weekly decisions), the read-only rules for the person's tools, and the build steps.
- **MCP server:** `scripts/onboarding-mcp.mjs` is a local stdio server over a running dev server. It provides:
  - `get_onboarding_context`;
  - `save_business_brief`, which merges into an existing brief and registers the tools read as citable `mcp` sources;
  - `start_business_mapping`, `read_company_definition` and `submit_business_mapper_draft`;
  - `publish_business_map`;
  - `get_authoring_guide`, with paths, the process schema, skeletons and the IDs that exist;
  - `save_company_files`, which writes processes, people and tools only.
- **Validation:** `scripts/company-authoring.mjs` compiles a staged copy with the new files before anything is written. On an error nothing changes, and the compiler's message goes back to the agent. Existing files are replaced only with `replace: true`.

With `npm run dev` running, add both to Claude Code for one company (replace the path and company ID):

```sh
claude mcp add workmap-onboarding -- node --experimental-strip-types /path/to/workmap/scripts/onboarding-mcp.mjs http://127.0.0.1:5181 <company-id>
mkdir -p ~/.claude/skills && ln -s /path/to/workmap/skills/workmap-onboarding ~/.claude/skills/
```

Then ask it to "onboard my business into Workmap". For Codex, add the same server with `codex mcp add workmap-onboarding -- node …`, and point it at the skill file. Codex hasn't been tried yet. Set `CONTROL_STATION_PUBLIC_ORIGIN` on the server when the person's browser reaches the app through a preview proxy, so the link works.

Trials (2026-12-02, Claude Code, no business MCPs connected):
- **The conversation:** about 10 minutes over six questions produced the kitchen-business brief.
- **The build:** from that brief in a new company, it took 8 minutes and $2.51. It wrote 4 departments, 7 objects, 54 properties, 7 links, 22 actions, 3 processes (28 states, all 21 transitions bound to actions, no issues), 5 people and 9 tools.
- **A follow-up:** adding the company map and SIPOC took 1.6 minutes and $0.83.

The skill tells the agent to look at the person's connected tools first, but no business tools were connected in these trials, so that part hasn't been tested yet.

### Beta flow (website → Claude Code → Workmap)

The beta onboarding has three parts:

1. **Website:** the "Get started" quiz on the Business.md site (`marketing/start.html`) asks why they use AI, whether their AI connects to their tools, which AI they use, their name, roles and website. It ends with a prompt for Claude Code (in **Code** mode) that carries those answers.
2. **Claude Code:** following `ONBOARDING.md`, Claude asks where Business.md should live and sets it up. It reads the structure of their tools and their website (a note in `memory/knowledge/`) and suggests their likely tasks. It saves all of this to the onboarding profile with `save_onboarding_profile`, opens Workmap on `#/onboarding`, then waits with `wait_for_onboarding`.
3. **Workmap:** the person adds their email, confirms what was learnt, their tasks, tools and the key records that result in revenue (designs, clients, orders; not emails or meetings), and answers how records connect and who does what. They review the findings and press **Build**. That saves the brief and marks the profile `ready-to-build`. Claude then builds (setting `building`, then `built`), including Intelligence sources for each object, and the page shows the result.

The profile lives in `.control-station/onboarding/profile.json` (`scripts/onboarding-profile.mjs`). The app reads it through `/api/onboarding-profile`. The page may only add the email and move the status to `in-control-station` or `ready-to-build`, and the status never moves backwards.

## Workflow

1. **Business brief:** describe the business, the mapping purpose and up to ten questions.
2. **Sources:** upload UTF-8 `.md`, `.txt`, `.csv` or `.json` files (150 KB/file, 600 KB/session, 30 sources), The user's brief is always evidence. Upload exported app or agent2kb Markdown; Workmap makes no app connections.
3. **Map with an agent:** explicitly prepare a run, copy the instruction to the connected client or download its complete packet. The agent calls `start_business_mapping` on the workmap-onboarding MCP server and returns `submit_business_mapper_draft`, or returns JSON for import. No polling or automatic model run occurs. Use **Check for agent draft** to retrieve the result.
4. **Review & publish:** inspect primary concepts, every property/link/action, evidence, competency walkthroughs, IA and open questions. Revise JSON or have the agent resubmit. Validate the complete company and inspect exact proposed files. A checkbox records review of that exact draft before publication.

Changing saved inputs clears the prior run/draft. Late agent results and concurrent edits fail revision checks. Publication also fails if company definitions have changed since the run started. Restart the run against the latest company rather than silently overwriting new work.

## Markdown is canonical

Publication creates or updates these existing Workmap shelves:

- `business-map/groups/<id>.md`
- `business-map/objects/<id>.md`
- `business-map/properties/<object-id>.<property-id>.md` (underscores in the definition ID become hyphens; field IDs are retained, collisions rejected)
- `business-map/relationships/<id>.md`
- `business-map/actions/<id>.md`
- `business-mapper/<run>/report.md` and `sources.md` for the agreed model, workflow/IA, evidence and limitations
- `.control-station/views/business-map.json` for presentation positions

Existing IDs reuse canonical paths; different definition kinds cannot take over an ID. Unrelated documents and metadata remain intact. Properties use the existing shared-definition/binding format. Generated definitions retain `status: draft`; business owners are recorded separately from the compiler's existing owner-reference field. Actions always have `review: human`. Primary/supporting visibility is an object field, not a deletion of supporting definitions.

The portable [brain-model compiler](../scripts/brain-model.mjs) is extracted from the existing compiler without changing its validation rules. Publication validates the whole merged company, including references from unaffected processes. The local adapter writes atomically per file, restores originals on failure and recompiles the persisted workspace. Sessions live in the ignored `.control-station/mapper/session.json`; saving a draft does not create business definitions.

## Verification


Checks: `npm test`, `npm run build`, `npm run lint`; the skill validator checks `skills/business-mapper`. Drafts are bounded to 900 KB and 400 definitions (including properties); generated files are bounded to 4 MB. Feature tests cover canonical Markdown round trips and updates, identity/evidence/reference validation, source/run invalidation, explicit review and publication. Browser verification uses an isolated temporary company, never a real company workspace.
