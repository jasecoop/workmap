// Add a step by describing it: the local side. The page sends one line and
// where it goes; this runs the person's own AI (the one that started
// Workmap: Claude Code or Codex) in the folder, and sends back a draft of
// steps. Nothing is written here: the draft goes onto the map unsaved, and
// the person keeps it or not.
//
//   GET  /api/describe-step?company=<id>   which AI will answer, or none
//   POST /api/describe-step?company=<id>   { process, container, text, insertion }
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { companyRoot } from "./companies.mjs";
import { readBrain } from "./compile-brain.mjs";
import { cleanDraft, draftSchema } from "../src/features/processes/describe-step.mjs";

const AIS = {
  claude: { id: "claude", name: "Claude Code", command: "claude" },
  codex: { id: "codex", name: "Codex", command: "codex" },
};

const onPath = (command) =>
  spawnSync(process.platform === "win32" ? "where" : "which", [command], { stdio: "ignore" }).status === 0;

/** The AI to ask: the one Workmap was started from (it leaves its mark in
 * the environment), else whichever is installed. WORKMAP_AI=claude, codex
 * or none chooses. */
export function detectAI(env = process.env, has = onPath) {
  const chosen = (env.WORKMAP_AI ?? "").toLowerCase();
  if (chosen === "none") return null;
  if (AIS[chosen]) return has(AIS[chosen].command) ? AIS[chosen] : null;
  const agent = (env.AI_AGENT ?? "").toLowerCase();
  if ((env.CLAUDECODE || agent.startsWith("claude")) && has("claude")) return AIS.claude;
  if ((agent.includes("codex") || Object.keys(env).some((k) => k.startsWith("CODEX_"))) && has("codex"))
    return AIS.codex;
  if (has("claude")) return AIS.claude;
  if (has("codex")) return AIS.codex;
  return null;
}

const title = (x) => x.title ?? x.name ?? x.id;

/** What the folder has, by ID: who can do a step, agents, tools, objects. */
export function catalogueOf(brain, container) {
  return {
    doers: [...brain.people.map((p) => p.id), ...brain.groups.map((g) => g.id)],
    agents: brain.agents.map((a) => a.id),
    tools: brain.tools.map((t) => t.id),
    objects: brain.objects.map((o) => o.id),
    mapObject: container.object ?? null,
  };
}

/** The statuses a map may use when its object's status is a fixed list. */
export function allowedStatuses(brain, container) {
  const property = brain.objects
    .find((o) => o.id === container.object)
    ?.properties.find((p) => p.id === container.state_property);
  return property?.type === "enum" ? (property.options ?? []) : null;
}

const SYSTEM = `You add steps to a Workmap: a map of how a business does a piece of work.
A step is an action someone (a person or an AI agent) does, which moves the work from one status to the next.
A review is a step where a person checks the action just before it.
Turn the person's description into steps. Use the fewest steps that say it: usually one. Add a review only when the words ask for someone to check or approve.
Titles start with a verb and are short ("Email the customer", "Check the photos").
Use only IDs from the lists you're given; leave a field null or empty when nothing fits. Never invent IDs.
Words starting with @ name something from the lists.
"instructions" is what happens, in the person's own words, tidied into one or two sentences.
"status_after" is a short status name for the work after that step (e.g. "Customer told"). Reuse a status from the map when one fits.
Reply only in the given JSON schema.`;

/** Where the new step goes, in words, with the statuses it must not reuse
 * (a step that ends where it started doesn't move the work on). */
function placement(container, insertion) {
  const t = (container.transitions ?? []).find((x) => x.id === insertion.edge?.id);
  if (insertion.needs === "after")
    return [
      `Between status "${insertion.from}" and the step "${t?.title ?? "next"}"${t?.to ? ` (which leads to "${t.to}")` : ""}.`,
      `Name the status after the last new step in its status_after. It must not be "${insertion.from}"${t?.to ? ` or "${t.to}"` : ""}.`,
    ];
  if (insertion.needs === "before")
    return [
      `Between the step "${t?.title ?? "before"}"${t?.from ? ` (which starts from "${t.from}")` : ""} and status "${insertion.to}", where the last new step leads.`,
      `Name the status just before the first new step in status_before. It must not be "${insertion.to}"${t?.from ? ` or "${t.from}"` : ""}.`,
    ];
  return ["On its own, not joined to other steps yet."];
}

/** The question for the AI: the line, where it goes, and what the folder has. */
export function promptFor({ text, container, insertion, brain }) {
  const allowed = allowedStatuses(brain, container);
  const steps = (container.transitions ?? []).map((t) => `- ${t.code ? `${t.code} ` : ""}${t.title} (${t.from ?? "?"} → ${t.to ?? "?"})`);
  const lines = [
    `Map: ${container.title}${container.object ? ` (the work is a ${title(brain.objects.find((o) => o.id === container.object) ?? { id: container.object })})` : ""}`,
    "",
    "Steps already on the map:",
    ...(steps.length ? steps : ["(none yet)"]),
    "",
    `Statuses on the map: ${(container.states ?? []).map((s) => s.label).join(", ") || "(none yet)"}`,
    ...(allowed ? [`Statuses must be one of: ${allowed.join(", ")}`] : []),
    "",
    "Where the new step goes:",
    ...placement(container, insertion),
    "",
    "People and areas (id: name):",
    ...brain.people.map((p) => `- ${p.id}: ${p.title}${p.role && p.role !== p.title ? ` (${p.role})` : ""}`),
    ...brain.groups.map((g) => `- ${g.id}: ${g.name} (area)`),
    "",
    "Agents (id: name):",
    ...(brain.agents.length ? brain.agents.map((a) => `- ${a.id}: ${title(a)}`) : ["(none)"]),
    "",
    "Tools (id: name):",
    ...(brain.tools.length ? brain.tools.map((t) => `- ${t.id}: ${t.title}`) : ["(none)"]),
    "",
    "Objects (id: name):",
    ...brain.objects.map((o) => `- ${o.id}: ${o.name}`),
    "",
    "The step, as the person describes it:",
    text,
  ];
  return lines.join("\n");
}

/** The draft from the AI's reply, wherever the JSON is. */
export function parseReply(raw) {
  const pick = (value) => {
    if (value && typeof value === "object") return value;
    if (typeof value !== "string") return null;
    const start = value.indexOf("{"),
      end = value.lastIndexOf("}");
    if (start < 0 || end < start) return null;
    try {
      return JSON.parse(value.slice(start, end + 1));
    } catch {
      return null;
    }
  };
  let outer = null;
  try {
    outer = JSON.parse(raw);
  } catch {
    return pick(raw);
  }
  // Claude Code's JSON output wraps the answer.
  if (outer && typeof outer === "object" && ("structured_output" in outer || "result" in outer))
    return pick(outer.structured_output) ?? pick(outer.result);
  return pick(outer);
}

function run(command, args, { input, cwd, env, timeout }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
    let out = "",
      err = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("The AI took too long to answer."));
    }, timeout);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(err.trim().split("\n").slice(-3).join(" ") || `The AI stopped (exit ${code}).`));
    });
    child.stdin.end(input);
  });
}

/** Ask the AI. Claude Code answers in one call with no tools; Codex runs
 * read-only and writes its last message to a file. */
export async function askAI(ai, prompt, { cwd, timeout = 120_000 } = {}) {
  const env = { ...process.env };
  // A Claude Code session started from inside another refuses to run.
  delete env.CLAUDECODE;
  if (ai.id === "claude") {
    const out = await run(
      "claude",
      [
        "-p",
        "--output-format",
        "json",
        "--json-schema",
        JSON.stringify(draftSchema),
        "--tools",
        "",
        "--strict-mcp-config",
        "--no-session-persistence",
        "--model",
        process.env.WORKMAP_AI_MODEL || "sonnet",
        "--system-prompt",
        SYSTEM,
      ],
      { input: prompt, cwd, env, timeout },
    );
    return parseReply(out);
  }
  const dir = mkdtempSync(join(tmpdir(), "workmap-step-"));
  try {
    writeFileSync(join(dir, "schema.json"), JSON.stringify(draftSchema));
    await run(
      "codex",
      [
        "exec",
        "--skip-git-repo-check",
        "-s",
        "read-only",
        "--output-schema",
        join(dir, "schema.json"),
        "-o",
        join(dir, "answer.json"),
        ...(process.env.WORKMAP_AI_MODEL ? ["-m", process.env.WORKMAP_AI_MODEL] : []),
        "-",
      ],
      { input: `${SYSTEM}\n\n${prompt}`, cwd, env, timeout },
    );
    return parseReply(readFileSync(join(dir, "answer.json"), "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 1_000_000) throw new Error("Too much to read.");
  }
  return JSON.parse(body || "{}");
}

export function describeStepMiddleware({ rootOf = companyRoot, ai = detectAI(), ask = askAI } = {}) {
  return async (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/api/describe-step") return next();
    const send = (status, payload) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(payload));
    };
    // It runs a program on this computer: only for the page Workmap serves.
    const host = req.headers.host ?? "";
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))
      return send(403, { error: "Local access only." });
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== host) return send(403, { error: "Local access only." });
    if (req.method === "GET") return send(200, { ai: ai?.name ?? null });
    if (req.method !== "POST") return send(405, { error: "Method not allowed." });
    if (!(req.headers["content-type"] ?? "").startsWith("application/json"))
      return send(415, { error: "Send JSON." });
    if (!ai)
      return send(503, {
        error: "No AI is connected. Start Workmap from Claude Code or Codex to describe steps.",
      });
    let root;
    try {
      root = rootOf(url.searchParams.get("company") ?? "");
    } catch (error) {
      return send(400, { error: error.message });
    }
    try {
      const { text, container, insertion } = await readJson(req);
      if (typeof text !== "string" || !text.trim()) return send(400, { error: "Describe the step first." });
      if (!container || !Array.isArray(container.transitions)) return send(400, { error: "Which map is this for?" });
      const brain = readBrain(root);
      const prompt = promptFor({
        text: text.trim().slice(0, 2000),
        container,
        insertion: insertion ?? { from: null, to: null, needs: null, edge: null },
        brain,
      });
      const reply = await ask(ai, prompt, { cwd: root });
      const draft = cleanDraft(reply, catalogueOf(brain, container));
      if (!draft.steps.length) return send(502, { error: `${ai.name} didn't send back a step. Try wording it differently.` });
      return send(200, { ai: ai.name, draft, allowed: allowedStatuses(brain, container) });
    } catch (error) {
      return send(502, { error: error.message });
    }
  };
}
