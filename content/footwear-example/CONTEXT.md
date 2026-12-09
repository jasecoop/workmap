# Folder contract — linked records, one meaning each

Each record is one Markdown file with YAML frontmatter: a stable `id`, a `kind`, a `title` and a `summary`, then the record's instructions or description in the body. Records link to each other by ID.

## Inputs
- Reference: `company.md`, `_shared/agent-policy.md`.
- Working: the one record the task is about, and only the records it links to.

## Process
1. Find the record in its folder. Search by title or ID; don't load whole folders.
2. Follow links to related records only when the task needs them.
3. Edit the canonical Markdown file, or use Workmap's editor. Keep stable IDs; change titles freely.
4. Run `npx workmap check .` from this folder after saving.

## Outputs
Updated records in their existing homes. Workmap writes its own derived files under `.control-station/`; never edit those by hand.

## Check
`npx workmap check .` validates the records and their links and prints the first problem it finds. A pass means the files are structurally valid, never that a process works in practice or that an action is approved.
