// The right-hand side of the step window when a step follows a file: the
// file is the one source of truth. People read a summary made from it,
// agents follow the file, and the background files come straight from its
// Inputs table. The summary is never edited here; when the file changes
// after the summary was made, the summary is marked out of date.
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  FolderOpen,
} from "lucide-react";
import brain, { companyId } from "@/lib/brain";
import { MarkdownView } from "@/components/markdown-view";
import type { StepFile, StepSummary } from "./lifecycle-types";

/** A step, or a decision (id `decision:<id>`, title its question). */
export type FileFollower = {
  id: string;
  title: string;
  file?: string | null;
  summary?: StepSummary;
};
import "./step-file.css";

type Tab = "summary" | "file" | "flow";

const day = (value: string | undefined) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

/** Which other steps load each background file, by path. */
function usersOf(processId: string, key: string) {
  const users = new Map<string, string[]>();
  for (const process of brain.processes)
    for (const c of process.lifecycle?.containers ?? [])
      for (const t of c.transitions) {
        const id = `${c.id}/${t.id}`;
        if (process.id === processId && id === key) continue;
        for (const b of brain.stepFiles?.[process.id]?.[id]?.background ?? [])
          if (b.path) users.set(b.path, [...(users.get(b.path) ?? []), t.title]);
      }
  return users;
}

function CopyLine({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="step-file-copy">
      <code>{text}</code>
      <button
        type="button"
        aria-label={label}
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/** The file Workmap read for a step, when it's the step's current file. */
export function stepFileInfo(
  processId: string,
  containerId: string,
  transition: FileFollower,
): StepFile | undefined {
  const saved = brain.stepFiles?.[processId]?.[`${containerId}/${transition.id}`];
  return saved && saved.file === transition.file
    ? {
        ...saved,
        background: (saved.background ?? []).map((b) => ({ ...b, from: b.from ?? [] })),
        outputs: saved.outputs ?? [],
      }
    : undefined;
}

/** A step's text as summary lines: one per line, list markers dropped. */
export const summaryLines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "").trim())
    .filter(Boolean);

export function StepFilePanel({
  processId,
  containerId,
  transition,
}: {
  processId: string;
  containerId: string;
  transition: FileFollower;
}) {
  const key = `${containerId}/${transition.id}`;
  const saved = brain.stepFiles?.[processId]?.[key];
  // The file Workmap read is for the saved step; a path changed in this
  // window shows once it's saved.
  // Older map data may lack the newer lists; treat them as empty.
  const info: StepFile | undefined =
    saved && saved.file === transition.file
      ? {
          ...saved,
          background: (saved.background ?? []).map((b) => ({ ...b, from: b.from ?? [] })),
          outputs: saved.outputs ?? [],
        }
      : undefined;
  const [tab, setTab] = useState<Tab>("summary");
  const [reveal, setReveal] = useState("");
  const users = useMemo(() => usersOf(processId, key), [processId, key]);
  const summary = transition.summary;
  const prompt = `Update the summary for "${transition.title}" from its file ${transition.file}`;

  async function openFolder() {
    setReveal("");
    const response = await fetch(
      `/api/step-file/reveal?company=${encodeURIComponent(companyId)}&path=${encodeURIComponent(transition.file ?? "")}`,
      { method: "POST" },
    ).catch(() => null);
    if (!response?.ok)
      setReveal(
        "Couldn't open the folder on this computer. The path is above; copy it to find the file.",
      );
  }

  return (
    <aside className="step-instructions step-file" aria-labelledby="step-file-title" data-finish="how">
      <div className="step-file-head">
        <h3 id="step-file-title">
          <FileText aria-hidden="true" />
          Instructions
        </h3>
        <button type="button" className="step-file-button" onClick={openFolder}>
          <FolderOpen aria-hidden="true" />
          Open in folder
        </button>
      </div>
      <div className="step-file-path" title={transition.file ?? ""}>
        {info?.section ? (
          <>
            {info.path}
            <span> § {info.section}</span>
          </>
        ) : (
          transition.file
        )}
      </div>
      {reveal && <p className="step-file-reveal">{reveal}</p>}
      <p className="step-file-lede">
        Agents follow the file. The summary is made from it for people, so it
        can't be edited here: change the file instead.
      </p>

      {!info ? (
        <p className="step-file-pending">
          Save the step to read this file.
        </p>
      ) : (
        <>
          <div className="step-file-tabs" role="tablist" aria-label="Instructions">
            {(
              [
                ["summary", "Summary", null],
                ["file", "File", null],
                ["flow", "Inputs & outputs", info.background.length + info.outputs.length],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
              >
                {label}
                {count !== null && <span>{count}</span>}
              </button>
            ))}
          </div>

          {tab === "summary" && (
            <div className="step-file-body" role="tabpanel">
              {info.summary === "stale" && (
                <div className="step-file-stale" role="status">
                  <AlertTriangle aria-hidden="true" />
                  <div>
                    <strong>The file changed after this summary was made</strong>
                    <p>
                      The summary is from {day(summary?.on) || "an earlier version"}{" "}
                      and may be wrong. Follow the file until it's updated.
                    </p>
                    <button type="button" className="step-file-button" onClick={() => setTab("file")}>
                      Read the file
                    </button>
                  </div>
                </div>
              )}
              {summary ? (
                <div
                  className="step-file-summary"
                  data-stale={info.summary === "stale" || undefined}
                >
                  <p className="step-file-summary-text">{summary.text}</p>
                  {summary.points && summary.points.length > 0 && (
                    <ul>
                      {summary.points.map((point, i) => (
                        <li key={i}>
                          <span className="step-bullet" aria-hidden="true" />
                          {point}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : info.steps.length > 0 ? (
                <div className="step-file-summary">
                  <p className="step-file-from">
                    Straight from the file's Process section, so it can't go
                    out of date.
                  </p>
                  <ol>
                    {info.steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
              ) : (
                <p className="step-file-pending">
                  No summary yet. Read the file, or ask your AI to write one.
                </p>
              )}
              {info.summary === "fresh" ? (
                <div className="step-file-fresh">
                  <Check aria-hidden="true" />
                  Matches the file
                  {(summary?.on || summary?.by) &&
                    ` · made ${[day(summary?.on), summary?.by && `by ${summary.by}`]
                      .filter(Boolean)
                      .join(" ")}`}
                </div>
              ) : (
                <div className="step-file-ask">
                  <p>
                    {info.summary === "stale"
                      ? "To update it, paste this into your AI (for example Claude Code):"
                      : "To add a summary, paste this into your AI (for example Claude Code):"}
                  </p>
                  <CopyLine text={prompt} label="Copy the request" />
                </div>
              )}
            </div>
          )}

          {tab === "file" && (
            <div className="step-file-body" role="tabpanel">
              <div className="step-file-document">
                <MarkdownView text={info.text} />
              </div>
              <p className="step-file-note">
                {info.section
                  ? `The “${info.section}” section of ${info.path.split("/").at(-1)} · ${info.lines} lines`
                  : `${info.lines} lines`}{" "}
                · read from the folder when the map loaded
              </p>
            </div>
          )}

          {tab === "flow" && (
            <div className="step-file-body" role="tabpanel">
              {(() => {
                const handed = info.background.filter((b) => b.from.length || !b.exists);
                const background = info.background.filter((b) => b.exists && !b.from.length);
                const row = (b: (typeof info.background)[number], i: number, note: string) => {
                  const also = b.path ? users.get(b.path) ?? [] : [];
                  return (
                    <li key={i}>
                      <div className="step-file-list-path" title={b.path ?? b.written}>
                        <FileText aria-hidden="true" />
                        <span>{b.written.replace(/^\.\//, "")}</span>
                      </div>
                      {b.why && (
                        <p>
                          <span>Why:</span> {b.why}
                        </p>
                      )}
                      <small>
                        {note ||
                          [
                            b.scope === "Named in the step"
                              ? "Named in the step's text"
                              : b.scope && !/^full file$/i.test(b.scope)
                                ? `Loads: ${b.scope}`
                                : "Loads the full file",
                            also.length
                              ? `also used by ${[...new Set(also)].join(", ")}`
                              : "only this step",
                          ].join(" · ")}
                      </small>
                    </li>
                  );
                };
                return (
                  <>
                    <section className="step-file-group">
                      <h4>From earlier steps</h4>
                      <p className="step-file-explain">
                        Work an earlier step made and handed over. Edit it there
                        and this step picks up your changes.
                      </p>
                      {handed.length ? (
                        <ul className="step-file-list">
                          {handed.map((b, i) =>
                            row(
                              b,
                              i,
                              b.from.length
                                ? `Made by ${b.from.map((f) => f.title).join(", ")}`
                                : "Made while the work runs",
                            ),
                          )}
                        </ul>
                      ) : (
                        <p className="step-file-pending">Nothing: this step starts from scratch or from what you tell it.</p>
                      )}
                    </section>
                    <section className="step-file-group">
                      <h4>Background</h4>
                      <p className="step-file-explain">
                        Files the agent loads <strong>as background</strong>: not
                        instructions, but what it should know, like a style guide
                        handed over with a task.
                      </p>
                      {background.length ? (
                        <ul className="step-file-list">{background.map((b, i) => row(b, i, ""))}</ul>
                      ) : (
                        <p className="step-file-pending">None listed.</p>
                      )}
                    </section>
                    <section className="step-file-group">
                      <h4>Produces</h4>
                      {info.outputs.length ? (
                        <ul className="step-file-list">
                          {info.outputs.map((o, i) => (
                            <li key={i}>
                              <div className="step-file-list-path" title={o.path ?? o.written}>
                                <FileText aria-hidden="true" />
                                <span>{o.written.replace(/^\.\//, "")}</span>
                              </div>
                              {(o.artifact || o.format) && (
                                <p>{[o.artifact, o.format].filter(Boolean).join(": ")}</p>
                              )}
                              <small>
                                {o.usedBy.length
                                  ? `Used by ${o.usedBy.map((u) => u.title).join(", ")}`
                                  : o.project
                                    ? "Saved in the project the agent works in"
                                    : "The final result: no later step reads it"}
                              </small>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="step-file-pending">
                          The file doesn't say it saves anything; the result stays in the conversation.
                        </p>
                      )}
                    </section>
                    <p className="step-file-note">
                      Read straight from the file (its Inputs and Outputs tables, or
                      the files it names), so these lists can't drift either.
                    </p>
                  </>
                );
              })()}
            </div>
          )}

        </>
      )}
    </aside>
  );
}
