// Prompt files: the Markdown a decision's AI follows, and what a step does in
// the describer's own words. While a map is being edited they're plain text
// on the decision (`rules`) or step (`description`); saving turns them into
// files in the folder and leaves only the path on the map:
//
//   decisions/<process>/<question>.md     # Question / Answer with one of… / ## How to decide
//   instructions/<process>/<step>.md      # Step / what happens here
//
// The files are the source: reopening a window reads them back.

const slug = (text) =>
  (text ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50) || "item";

/** True when this map wrote the file (and may rewrite it). */
export const ownsFile = (file, folder, processId) =>
  typeof file === "string" && file.startsWith(`${folder}/${processId}/`);

/** The prompt a decision's AI follows: the question, the answers it must pick
 * from, then the rules. */
export function decisionPrompt(decision) {
  const answers = (decision.answers ?? []).filter((a) => a.trim());
  const rules = (decision.rules ?? []).map((r) => r.trim()).filter(Boolean);
  return [
    `# ${decision.question.trim()}`,
    "",
    answers.length
      ? `Answer with one of: ${answers.join(", ")}`
      : "Answer with one of the answers on the map.",
    "",
    "## How to decide",
    "",
    ...(rules.length ? rules.map((r) => `- ${r}`) : ["- (No rules yet.)"]),
    "",
  ].join("\n");
}

/** The rules written in a decision's prompt file. */
export function rulesFromPrompt(text) {
  const lines = (text ?? "").split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s+How to decide/i.test(l));
  if (start === -1) return [];
  const rules = [];
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,6}\s/.test(line)) break;
    const m = line.match(/^\s*[-*]\s+(.*)$/);
    if (m && m[1].trim() && m[1].trim() !== "(No rules yet.)") rules.push(m[1].trim());
  }
  return rules;
}

/** A step's file: its title, then what happens, as written. */
export const stepPrompt = (step) =>
  `# ${step.title.trim()}\n\n${(step.description ?? "").trim()}\n`;

/** What happens in a step, read back from its file (the title line dropped). */
export function descriptionFromPrompt(text) {
  return (text ?? "").replace(/^#\s[^\n]*\n+/, "").trim();
}

/**
 * Turn written rules and descriptions into files to save with the process.
 * Returns the lifecycle as it should be saved (paths only) and the files.
 */
export function withPromptFiles(processId, lifecycle) {
  const files = [];
  const used = new Set();
  const pathFor = (folder, current, name) => {
    if (ownsFile(current, folder, processId) && !used.has(current)) {
      used.add(current);
      return current;
    }
    const base = `${folder}/${processId}/${slug(name)}`;
    let path = `${base}.md`;
    for (let n = 2; used.has(path); n++) path = `${base}-${n}.md`;
    used.add(path);
    return path;
  };
  // Paths already taken by files this map keeps.
  for (const c of lifecycle.containers) {
    for (const t of c.transitions)
      if (t.description === undefined && ownsFile(t.file, "instructions", processId))
        used.add(t.file);
    for (const d of c.decisions ?? [])
      if (d.rules === undefined && ownsFile(d.file, "decisions", processId))
        used.add(d.file);
  }
  const containers = lifecycle.containers.map((c) => ({
    ...c,
    transitions: c.transitions.map((t) => {
      if (t.description === undefined) return t;
      const next = { ...t };
      delete next.description;
      if (!t.description.trim()) {
        if (ownsFile(t.file, "instructions", processId)) {
          delete next.file;
          delete next.summary;
        }
        return next;
      }
      const path = pathFor("instructions", t.file, t.title);
      files.push({ path, text: stepPrompt(t) });
      next.file = path;
      // The description replaces typed instruction lines; a summary of an
      // older version no longer fits.
      delete next.instructions;
      if (t.file !== path) delete next.summary;
      return next;
    }),
    decisions: c.decisions?.map((d) => {
      if (d.rules === undefined) return d;
      const next = { ...d };
      delete next.rules;
      if (d.decided_by === "person" || (d.source ?? "written") !== "written")
        return next;
      const path = pathFor("decisions", d.file, d.question);
      files.push({ path, text: decisionPrompt(d) });
      next.file = path;
      if (d.file !== path) delete next.summary;
      return next;
    }),
  }));
  for (const c of containers) if (c.decisions === undefined) delete c.decisions;
  return { lifecycle: { ...lifecycle, containers }, files };
}
