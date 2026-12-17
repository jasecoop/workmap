// The onboarding profile: what the person told us and what Claude Code found,
// shared between the AI harness (which writes it) and Workmap's
// onboarding (which reads it, adds the email and marks it ready to build).
// Stored in the workspace at .workmap/onboarding/profile.json (read from
// .control-station/ in a folder made before the rename).
//
// Status moves forward only:
//   collecting → in-workmap → checking-records → ready-to-build → building → built
//
// checking-records: the person has reached "Check your records", so Claude
// Code reads the fields of each record from the connected tools and saves
// them with save_record_properties.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { companyRoot } from "./companies.mjs";
import { readableStatePath, statePath } from "./workspace-layout.mjs";

export const statuses = ["collecting", "in-workmap", "checking-records", "ready-to-build", "building", "built"];
const profileFile = (root) => join(root, statePath("onboarding/profile.json"));
const readableProfile = (root) => join(root, readableStatePath(root, "onboarding/profile.json"));

export class ProfileError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);
const list = (v, max, each) =>
  Array.isArray(v) ? v.slice(0, max).map(each).filter((x) => x !== undefined) : undefined;
const SESSION = /^[A-Za-z0-9_-]{16,64}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,63}$/;

// Keep only known fields, with sane sizes. Unknown fields are dropped.
export function cleanPatch(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new ProfileError("Send an object.");
  const out = {};
  const set = (key, value) => {
    if (value !== undefined) out[key] = value;
  };
  if (patch.usingFor !== undefined) {
    if (!usingForValues.includes(patch.usingFor))
      throw new ProfileError(`usingFor is one of ${usingForValues.join(", ")}.`);
    out.usingFor = patch.usingFor;
  }
  set("name", text(patch.name, 120));
  set("roles", list(patch.roles, 12, (r) => text(r, 60) || undefined));
  set("website", text(patch.website, 300));
  set("description", text(patch.description, 2000));
  if (patch.aiConnectsTools !== undefined) {
    if (!["yes", "no", "not sure"].includes(patch.aiConnectsTools)) throw new ProfileError("aiConnectsTools is yes, no or not sure.");
    out.aiConnectsTools = patch.aiConnectsTools;
  }
  if (patch.email !== undefined) {
    const email = text(patch.email, 254) ?? "";
    if (email && !EMAIL.test(email)) throw new ProfileError("Enter a valid email address.");
    out.email = email;
  }
  if (patch.folder !== undefined) set("folder", text(patch.folder, 500));
  // The Workmap session ID from the website's sign-up ("My Workmap session: …"
  // in the prompt). Kept so a later Share or cloud sign-up can link this
  // workspace to that email. Nothing sends it anywhere.
  if (patch.session !== undefined) {
    const session = text(patch.session, 64) ?? "";
    if (session && !SESSION.test(session)) throw new ProfileError("session is the ID from the Workmap prompt.");
    out.session = session;
  }
  if (patch.learnt !== undefined) {
    const l = patch.learnt ?? {};
    out.learnt = {
      summary: text(l.summary, 1000) ?? "",
      notes: list(l.notes, 20, (n) => (n && text(n.title, 120) ? { title: text(n.title, 120), path: text(n.path, 300) ?? "" } : undefined)) ?? [],
    };
  }
  set(
    "tools",
    list(patch.tools, 40, (t) =>
      t && text(t.title, 120)
        ? { title: text(t.title, 120), app: text(t.app, 80) || undefined, connected: t.connected === true }
        : undefined,
    ),
  );
  set(
    "tasks",
    list(patch.tasks, 30, (t) =>
      t && text(t.title, 160)
        ? { title: text(t.title, 160), tools: list(t.tools, 6, (x) => text(x, 80) || undefined) ?? [], source: text(t.source, 40) ?? "" }
        : undefined,
    ),
  );
  // Revenue records found: what the business sells, delivers or bills, and
  // who pays, each with where it was found (a tool name, website, tasks).
  set(
    "records",
    list(patch.records, 12, (r) =>
      r && text(r.name, 60) ? { name: text(r.name, 60), source: text(r.source, 80) ?? "" } : undefined,
    ),
  );
  // Claude Code's guesses at the big steps, departments and other regular
  // processes, for the person to change.
  set(
    "suggestedFlow",
    list(patch.suggestedFlow, 8, (f) =>
      f && text(f.title, 60) ? { title: text(f.title, 60), note: text(f.note, 80) ?? "" } : undefined,
    ),
  );
  set("suggestedDepartments", list(patch.suggestedDepartments, 12, (d) => text(d, 40) || undefined));
  set("otherProcesses", list(patch.otherProcesses, 12, (d) => text(d, 80) || undefined));
  if (patch.map !== undefined) out.map = cleanMap(patch.map);
  if (patch.suggestedProperties !== undefined) out.suggestedProperties = cleanProperties(patch.suggestedProperties);
  // The records whose properties Claude Code has read, so it isn't asked twice.
  set("propertiesReadFor", list(patch.propertiesReadFor, 40, (r) => text(r, 60) || undefined));
  if (patch.status !== undefined) {
    if (!statuses.includes(patch.status)) throw new ProfileError(`status is one of ${statuses.join(", ")}.`);
    out.status = patch.status;
  }
  return out;
}

export const usingForValues = ["business", "department", "work", "project"];
const strings = (v, max, size) => list(v, max, (x) => text(x, size) || undefined) ?? [];

// What the person has mapped in Workmap: the big steps (with who looks after
// each and their description), departments and other regular processes.
export function cleanMap(map) {
  if (!map || typeof map !== "object" || Array.isArray(map)) throw new ProfileError("map is an object.");
  return {
    flow:
      list(map.flow, 8, (s) =>
        s && /^s\d{1,3}$/.test(s.id) && text(s.title, 60)
          ? {
              id: s.id,
              title: text(s.title, 60),
              note: text(s.note, 80) ?? "",
              owners: strings(s.owners, 12, 40),
              answer: typeof s.answer === "string" ? s.answer.slice(0, 2000) : "",
              followUps:
                list(s.followUps, 6, (f) =>
                  f && text(f.question, 200) ? { question: text(f.question, 200), answer: text(f.answer, 300) ?? "" } : undefined,
                ) ?? [],
              chat:
                list(s.chat, 40, (m) =>
                  m && ["user", "assistant"].includes(m.role) && text(m.text, 2000) && /^[ua]\d{1,4}$/.test(m.id)
                    ? { id: m.id, role: m.role, text: text(m.text, 2000) }
                    : undefined,
                ) ?? [],
              revision: Number.isInteger(s.revision) && s.revision >= 0 ? s.revision : 0,
              ...(["later", "skipped"].includes(s.parked) ? { parked: s.parked } : {}),
            }
          : undefined,
      ) ?? [],
    departments: strings(map.departments, 12, 40),
    otherProcesses:
      list(map.otherProcesses, 12, (p) => (p && text(p.title, 80) ? { title: text(p.title, 80), ticked: p.ticked === true } : undefined)) ?? [],
    // The records and their properties as the person confirmed them.
    ...(map.properties !== undefined ? { properties: cleanProperties(map.properties) } : {}),
  };
}

// One property of a record: its name, its kind (Text, Date, Money, Link…)
// and the tool it was read from.
const cleanProperty = (p, i) =>
  p && text(p.name, 60)
    ? {
        id: /^[a-z0-9-]{1,40}$/.test(p.id) ? p.id : `p${i + 1}`,
        name: text(p.name, 60),
        type: text(p.type, 30) ?? "",
        source: text(p.source, 60) ?? "",
        // Typical for this kind of tool, not read from theirs. "Suggested"
        // was the old way of saying so.
        ...(p.guessed === true || /^(suggested|guess(ed)?)$/i.test(p.source ?? "") ? { guessed: true } : {}),
      }
    : undefined;
// Records with their properties, and properties not yet placed on one.
export function cleanProperties(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ProfileError("properties is an object.");
  return {
    records:
      list(value.records, 12, (r) =>
        r && text(r.name, 60)
          ? {
              name: text(r.name, 60),
              sources: strings(r.sources, 6, 60),
              steps: strings(r.steps, 8, 60),
              properties: list(r.properties, 30, cleanProperty) ?? [],
            }
          : undefined,
      ) ?? [],
    unplaced: list(value.unplaced, 30, cleanProperty) ?? [],
  };
}

// The records named so far: the revenue records Claude Code found, plus any
// the person's step descriptions turned up.
function recordsNamed(profile) {
  const records = new Set((profile?.records ?? []).map((r) => r.name));
  for (const insight of Object.values(profile?.insights ?? {})) for (const r of insight.found?.records ?? []) records.add(r);
  return [...records];
}

/**
 * Save Claude Code's records and properties, read from the tools. A later
 * read (for records found since) adds to the earlier one: a record read
 * again replaces its old properties.
 */
export function saveSuggestedProperties(root, properties, now = new Date()) {
  const clean = cleanProperties(properties);
  const profile = readProfile(root);
  const before = profile?.suggestedProperties;
  const merged = before
    ? {
        records: [
          ...before.records.filter((r) => !clean.records.some((c) => c.name === r.name)),
          ...clean.records,
        ],
        unplaced: [
          ...before.unplaced,
          ...clean.unplaced.filter((p) => !before.unplaced.some((b) => b.name === p.name)),
        ],
      }
    : clean;
  // Each read numbers its own properties: renumber any ID used twice.
  const ids = new Set();
  let n = 0;
  const unique = (p) => {
    if (!ids.has(p.id)) return ids.add(p.id), p;
    while (ids.has(`p${++n}`));
    ids.add(`p${n}`);
    return { ...p, id: `p${n}` };
  };
  merged.records = merged.records.map((r) => ({ ...r, properties: r.properties.map(unique) }));
  merged.unplaced = merged.unplaced.map(unique);
  const readFor = new Set([...(profile?.propertiesReadFor ?? []), ...recordsNamed(profile), ...clean.records.map((r) => r.name)]);
  updateProfile(root, { suggestedProperties: merged, propertiesReadFor: [...readFor] }, now);
  return merged;
}

/**
 * The records Claude Code should read the properties of, and the tools they
 * live in. Asked as soon as the person is in Workmap, so Check your records
 * is ready when they reach it; asked again there for any records named since.
 * Undefined when there's nothing new to read.
 */
export function propertiesToRead(profile) {
  if (!["in-workmap", "checking-records"].includes(profile?.status)) return undefined;
  const done = profile.propertiesReadFor;
  // In the background, read once; the rest wait for Check your records.
  if (profile.status === "in-workmap" && done) return undefined;
  const records = recordsNamed(profile).filter((r) => !(done ?? []).includes(r));
  if (!records.length) return undefined;
  return {
    records,
    tools: (profile.tools ?? []).map((t) => t.title),
  };
}

// What Claude Code made of one step's description.
export function cleanInsight(insight) {
  if (!insight || typeof insight !== "object") throw new ProfileError("Send the insight as an object.");
  if (!Number.isInteger(insight.revision) || insight.revision < 0) throw new ProfileError("revision is the step's revision.");
  const confidence = Number(insight.confidence);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 4) throw new ProfileError("confidence is 0 to 4.");
  const followUp =
    insight.followUp && text(insight.followUp.question, 200)
      ? { question: text(insight.followUp.question, 200), options: strings(insight.followUp.options, 5, 60) }
      : undefined;
  return {
    revision: insight.revision,
    confidence: Math.round(confidence),
    summary: text(insight.summary, 300) ?? "",
    // The question to ask about this step next, in plain words.
    question: text(insight.question, 200) ?? "",
    // What Claude says back in the step's conversation.
    reply: text(insight.reply, 1200) ?? "",
    inside:
      list(insight.inside, 12, (x) =>
        x && text(x.title, 80) ? { title: text(x.title, 80), who: text(x.who, 60) || undefined, tools: strings(x.tools, 4, 40) } : undefined,
      ) ?? [],
    ...(followUp ? { followUp } : {}),
    found: {
      people: strings(insight.found?.people, 8, 60),
      records: strings(insight.found?.records, 8, 60),
      tools: strings(insight.found?.tools, 8, 60),
    },
  };
}

/** Save what Claude Code made of a step, kept beside the person's map. */
export function saveInsight(root, stepId, insight, now = new Date()) {
  const current = readProfile(root) ?? { version: 1, status: "collecting" };
  const step = current.map?.flow?.find((s) => s.id === stepId);
  if (!step) throw new ProfileError(`No step ${stepId} in the map.`, 404);
  const clean = cleanInsight(insight);
  const next = {
    ...current,
    insights: { ...(current.insights ?? {}), [stepId]: clean },
    version: 1,
    updated: now.toISOString(),
  };
  write(root, next);
  return clean;
}

/**
 * Steps for Claude Code to read: new steps it hasn't seen (to write an
 * opening question) and descriptions it hasn't read yet.
 */
export function stepsToRead(profile) {
  return (profile?.map?.flow ?? [])
    .filter((s) => {
      const insight = profile.insights?.[s.id];
      return !insight || insight.revision !== s.revision;
    })
    .map((s) => ({
      stepId: s.id,
      revision: s.revision,
      title: s.title,
      owners: s.owners,
      answer: s.answer,
      followUps: s.followUps,
      conversation: s.chat ?? [],
      previous: profile.insights?.[s.id],
    }));
}

function write(root, next) {
  const file = profileFile(root);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file + ".tmp", JSON.stringify(next, null, 2) + "\n");
  renameSync(file + ".tmp", file);
}

export function readProfile(root) {
  const file = readableProfile(root);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

// Merge a patch into the profile. Status can only move forward, so a stale
// page can't undo the build.
export function updateProfile(root, patch, now = new Date()) {
  const current = readProfile(root) ?? { version: 1, status: "collecting" };
  const clean = cleanPatch(patch);
  if (clean.status && statuses.indexOf(clean.status) < statuses.indexOf(current.status ?? "collecting"))
    delete clean.status;
  const next = { ...current, ...clean, version: 1, updated: now.toISOString() };
  write(root, next);
  return next;
}

// Wait until the profile reaches one of `wanted` (polling the file), or the
// timeout passes. Returns the profile either way. With `steps`, it also
// returns as soon as a step has a description Claude Code hasn't read.
export async function waitForStatus(root, wanted, { timeoutMs = 9 * 60_000, everyMs = 2000, steps = false } = {}) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const profile = readProfile(root);
    if (profile && wanted.includes(profile.status)) return { reached: true, profile };
    const toRead = steps ? stepsToRead(profile) : [];
    if (toRead.length) return { reached: false, toRead, profile };
    const readProperties = steps ? propertiesToRead(profile) : undefined;
    if (readProperties) return { reached: false, readProperties, profile };
    if (Date.now() >= until) return { reached: false, profile };
    await new Promise((r) => setTimeout(r, everyMs));
  }
}

// GET/POST /api/onboarding-profile?company=<id>, local and same-origin only.
export function onboardingProfileMiddleware(req, res, next, resolveRoot = companyRoot) {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/api/onboarding-profile") return next();
  const send = (status, data) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(data));
  };
  const host = req.headers.host ?? "";
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return send(403, { error: "Local workspace access only." });
  let root;
  try {
    root = resolveRoot(url.searchParams.get("company"));
  } catch {
    return send(404, { error: "Choose a registered company." });
  }
  if (req.method === "GET") return send(200, readProfile(root) ?? {});
  if (req.method !== "POST") return send(405, { error: "Unsupported request." });
  if (
    req.headers.origin !== "http://" + host ||
    req.headers["content-type"]?.split(";")[0] !== "application/json" ||
    req.headers["sec-fetch-site"] === "cross-site"
  )
    return send(403, { error: "Same-origin JSON requests required." });
  let bytes = 0;
  const chunks = [];
  req.on("data", (chunk) => {
    bytes += chunk.length;
    if (bytes <= 50_000) chunks.push(chunk);
  });
  req.on("end", () => {
    if (bytes > 50_000) return send(413, { error: "Request too large." });
    try {
      const patch = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      // The page may add the email, save the person's map and hand over to
      // Claude Code, nothing more.
      const allowed = Object.fromEntries(
        Object.entries(patch).filter(
          ([k, v]) => k === "email" || k === "map" || (k === "status" && ["in-workmap", "checking-records", "ready-to-build"].includes(v)),
        ),
      );
      send(200, updateProfile(root, allowed));
    } catch (e) {
      send(e instanceof ProfileError ? e.status : 400, {
        error: e instanceof ProfileError ? e.message : "The request was invalid.",
      });
    }
  });
}
