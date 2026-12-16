// The Action window (Paper: "Workmap · action window review", ⑤): the
// step's map card opened up on the left, and how it's done on the right.
//
// Left: a header band in the card's colour (code, Manual or Automation, and
// whether it's ready), then In and Out as two boxes with an arrow between,
// then who runs it, its tools and owner, then its review. Every chip opens
// the same menu as on the card (CardMenu).
//
// Right: what the step follows, as one FOLLOWS chip with its own menu, and
// that file as a Summary or the File itself. The summary is always made
// from the file, and says whether it still matches it.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  FolderOpen,
  LogIn,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserRound,
  Users,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import brain, { companyId } from "@/lib/brain";
import { MarkdownView } from "@/components/markdown-view";
import { logoSlug, ToolLogo } from "@/lib/tool-logo";
import { CardMenu, type CardMenuField, type CardMenuOpen } from "./CardMenu";
import { PersonOrAreaSelect } from "./ElementForms";
import { EntityNameInput } from "./EntityName";
import { CodeTag, ObjectChip } from "./NodeParts";
import { stepCardInfo } from "./StepCard";
import { stepFileInfo, summaryLines } from "./StepFilePanel";
import { initials } from "./StepStatus";
import { descriptionFromPrompt, ownsFile } from "./prompt-files.mjs";
import { finishParts, REVIEW_CHANNELS, whoOf } from "./step-model.mjs";
import { referenceText } from "@/lib/entity-references.mjs";
import type {
  LifecycleState,
  LifecycleTransition,
  ProcessContainer,
} from "./lifecycle-types";
import "./action-window.css";

const day = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};
const isLink = (file?: string | null) => !!file && /^https?:\/\//i.test(file);
const linkName = (file: string) => {
  try {
    const url = new URL(file);
    return url.hostname.replace(/^www\./, "");
  } catch {
    return file;
  }
};

export function ActionWindow({
  processId,
  container,
  value,
  onChange,
  code,
  review,
  reviewCode,
  reviewer,
  onReviewer,
  onMapChange,
  onFolderChanged,
  onOpenReview,
  onClose,
  more,
}: {
  processId: string;
  /** The map as saved in the draft, without this window's changes. */
  container: ProcessContainer;
  value: LifecycleTransition;
  onChange: (value: LifecycleTransition) => void;
  code?: string;
  /** The review on the map that checks this step, if there is one. */
  review?: LifecycleTransition;
  reviewCode?: string;
  /** Who reviews (an ID, "" for not chosen yet), or null when it's off. */
  reviewer: string | null;
  onReviewer: (reviewer: string | null) => void;
  /** A menu changed another step (the review's status) or added a status. */
  onMapChange: (patch: Partial<ProcessContainer>) => void;
  onFolderChanged?: (before: string, after: string) => void;
  /** Saves this step to the map and opens its review. */
  onOpenReview?: () => void;
  onClose: () => void;
  /** Settings that belong to the arrow, for now: answer, default, notes. */
  more?: ReactNode;
}) {
  const [menu, setMenu] = useState<CardMenuOpen | null>(null);
  // The map with this window's step in it, so the card's menus work here.
  const draft: ProcessContainer = useMemo(
    () => ({
      ...container,
      transitions: container.transitions.some((t) => t.id === value.id)
        ? container.transitions.map((t) => (t.id === value.id ? value : t))
        : [...container.transitions, value],
    }),
    [container, value],
  );
  const info = stepCardInfo(value, draft);
  const who = whoOf(value);
  const ai = who === "ai";
  const parts = finishParts(value);
  const missing = parts.filter((p) => !p.done);
  const open = (field: CardMenuField) => (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setMenu({ field, stepId: value.id, anchor: { left: r.left, top: r.top, bottom: r.bottom } });
  };
  const changed = (steps: LifecycleTransition[], states?: LifecycleState[]) => {
    const next = steps.find((t) => t.id === value.id);
    if (next && next !== value) onChange(next);
    const others = new Map(steps.filter((t) => t.id !== value.id).map((t) => [t.id, t]));
    const moved = container.transitions.some((t) => others.get(t.id) !== t);
    if (moved || states)
      onMapChange({
        transitions: container.transitions.map((t) => others.get(t.id) ?? t),
        ...(states ? { states } : {}),
      });
  };
  const object = brain.objects.find((o) => o.id === container.object)?.name;

  return (
    <div className="aw" data-who={who ?? "none"}>
      <div className="aw-card">
        <header className="aw-band">
          <div className="aw-band-top">
            <button
              type="button"
              className="aw-kind"
              onClick={open("code")}
              aria-label="Who does it: manual or automation"
            >
              <CodeTag code={code} kind={ai ? "ai" : "human"} />
              <span>
                Action · {who === null ? "Who does it?" : ai ? "Automation" : "Manual"}
              </span>
              <ChevronDown aria-hidden="true" />
            </button>
            <span
              className="aw-ready"
              data-ready={!missing.length || undefined}
              title={
                missing.length
                  ? `Still to do: ${missing.map((p) => p.label).join(", ")}`
                  : "Who does it and how it's done are both set"
              }
            >
              {missing.length ? (
                `To finish · ${missing.length}`
              ) : (
                <>
                  <Check aria-hidden="true" />
                  Ready
                </>
              )}
            </span>
          </div>
          <div className="step-window-name aw-title">
            <EntityNameInput
              value={value.title}
              mentions={value.mentions}
              onChange={(title, mentions) => onChange({ ...value, title, mentions })}
            />
          </div>
        </header>

        <div className="aw-card-body">
          <div className="aw-io">
            <div className="aw-io-box">
              <span className="aw-io-label">
                <LogIn aria-hidden="true" />
                In
              </span>
              {info.input && (
                <button type="button" className="aw-chip-button" onClick={open("in")}>
                  <ObjectChip id={info.input.id} name={info.input.object} state={info.input.state} />
                </button>
              )}
              {info.inputs.map((o) => (
                <button key={o.id} type="button" className="aw-chip-button" onClick={open("in")}>
                  <ObjectChip id={o.id} name={o.name} />
                </button>
              ))}
              <button type="button" className="aw-add" onClick={open("in")}>
                <Plus aria-hidden="true" />
                What it needs
              </button>
            </div>
            <ArrowRight className="aw-io-arrow" aria-hidden="true" />
            <div className="aw-io-box">
              <span className="aw-io-label">
                <LogOut aria-hidden="true" />
                Out
              </span>
              {info.output && (
                <button type="button" className="aw-chip-button" onClick={open("out")}>
                  <ObjectChip
                    id={info.output.id}
                    name={info.output.object}
                    state={info.output.state}
                    moved
                    menu
                  />
                </button>
              )}
              {info.outputs.map((o) => (
                <button key={o.id} type="button" className="aw-chip-button" onClick={open("out")}>
                  <ObjectChip id={o.id} name={o.name} state={o.state} moved menu />
                </button>
              ))}
              <button type="button" className="aw-add" onClick={open("out")}>
                <Plus aria-hidden="true" />
                {object && !info.output ? `${object} status after this` : "What it makes or changes"}
              </button>
            </div>
          </div>

          <div className="aw-rows">
            <Row icon={ai ? Bot : UserCheck} label={ai ? "Runs on" : "Done by"}>
              <button type="button" className="aw-pick" onClick={open("doer")}>
                {info.runner ? (
                  <>
                    {info.runner.kind === "person" ? (
                      <span className="node-avatar">{initials(info.runner.name)}</span>
                    ) : info.runner.kind === "area" ? (
                      <Users aria-hidden="true" />
                    ) : info.runner.kind === "system" ? (
                      <Zap aria-hidden="true" />
                    ) : (
                      <Bot aria-hidden="true" />
                    )}
                    {info.runner.name}
                  </>
                ) : (
                  <span className="aw-muted">Choose…</span>
                )}
                <ChevronDown className="aw-caret" aria-hidden="true" />
              </button>
            </Row>
            <Row icon={Wrench} label="Tools">
              {info.tools.map((tool) => (
                <button key={tool.id} type="button" className="aw-pick" onClick={open("tools")}>
                  <ToolLogo
                    slug={logoSlug(tool.title)}
                    fallback={
                      <span className="step-tool-letter">
                        {tool.title.trim().charAt(0).toUpperCase()}
                      </span>
                    }
                    size={14}
                  />
                  {tool.title}
                </button>
              ))}
              <button type="button" className="aw-pick aw-pick-add" onClick={open("tools")}>
                <Plus aria-hidden="true" />
                {info.tools.length ? "" : "Add"}
              </button>
            </Row>
            <Row icon={UserRound} label="Owner">
              <button type="button" className="aw-pick" onClick={open("owner")}>
                {info.owner ? (
                  <>
                    {info.owner.kind === "person" ? (
                      <span className="node-avatar">{initials(info.owner.name)}</span>
                    ) : (
                      <span
                        className="aw-area"
                        style={{
                          background:
                            brain.groups.find((g) => g.id === value.owner)?.color ?? "#7a848d",
                        }}
                      />
                    )}
                    {info.owner.name}
                  </>
                ) : (
                  <span className="aw-muted">Choose…</span>
                )}
                <ChevronDown className="aw-caret" aria-hidden="true" />
              </button>
            </Row>
          </div>

          <ReviewBox
            title={value.title}
            review={review}
            code={reviewCode}
            reviewer={reviewer}
            onReviewer={onReviewer}
            onOpen={onOpenReview}
          />

          {more && (
            <details className="window-more aw-more">
              <summary>On the arrow: answer, default path, notes</summary>
              <div>{more}</div>
            </details>
          )}
        </div>
      </div>

      <HowItsDone
        processId={processId}
        containerId={container.id}
        value={value}
        onChange={onChange}
        onClose={onClose}
      />

      {menu && (
        <CardMenu
          key={`${menu.stepId}:${menu.field}`}
          open={menu}
          container={draft}
          code={code}
          onChange={changed}
          onFolderChanged={onFolderChanged}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Bot;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="aw-row">
      <span className="aw-row-label">
        <Icon aria-hidden="true" />
        {label}
      </span>
      <span className="aw-row-value">{children}</span>
    </div>
  );
}

/** "Review": a switch, then the review as an item that opens. */
function ReviewBox({
  title,
  review,
  code,
  reviewer,
  onReviewer,
  onOpen,
}: {
  title: string;
  review?: LifecycleTransition;
  code?: string;
  reviewer: string | null;
  onReviewer: (reviewer: string | null) => void;
  onOpen?: () => void;
}) {
  const on = reviewer !== null;
  const name = (id?: string | null) =>
    brain.people.find((p) => p.id === id)?.title ?? brain.groups.find((g) => g.id === id)?.name;
  const channel = review?.review?.via
    ? [
        REVIEW_CHANNELS.find(([v]) => v === review.review!.via)?.[1] ?? review.review.via,
        review.review.where?.trim(),
      ]
        .filter(Boolean)
        .join(" ")
    : undefined;
  return (
    <section className="aw-review" data-on={on || undefined}>
      <label className="aw-review-switch">
        <ShieldCheck aria-hidden="true" />
        <span>
          <strong>Review</strong>
          <small>Someone checks it before the work moves on</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => onReviewer(e.target.checked ? (review?.by ?? "") : null)}
        />
      </label>
      {on && review && reviewer === (review.by ?? "") ? (
        <div className="aw-review-item">
          <CodeTag code={code} kind="review" />
          <span className="aw-review-text">
            <strong>{referenceText(review.title) || `Review: ${referenceText(title)}`}</strong>
            <small>
              {["Review", channel, name(review.by) ?? "Who reviews?"].filter(Boolean).join(" · ")}
            </small>
          </span>
          {onOpen && (
            <button type="button" className="aw-open" onClick={onOpen}>
              Open
              <ArrowRight aria-hidden="true" />
            </button>
          )}
        </div>
      ) : on ? (
        <div className="aw-review-new">
          <PersonOrAreaSelect
            label="Who reviews?"
            value={reviewer}
            onChange={(id) => onReviewer(id ?? "")}
          />
          <p>
            {review
              ? "Saving changes who does the review."
              : `Adds “Review: ${referenceText(title) || "this step"}” next on the map. If changes are needed, it comes back here.`}
          </p>
        </div>
      ) : null}
    </section>
  );
}

/** The right side: what the step follows, and that file. */
function HowItsDone({
  processId,
  containerId,
  value,
  onChange,
  onClose,
}: {
  processId: string;
  containerId: string;
  value: LifecycleTransition;
  onChange: (value: LifecycleTransition) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"summary" | "file">("summary");
  const [menu, setMenu] = useState<DOMRect | null>(null);
  const [reveal, setReveal] = useState("");
  const owned = ownsFile(value.file, "instructions", processId);
  const link = isLink(value.file);
  const info = value.file && !link ? stepFileInfo(processId, containerId, value) : undefined;
  const legacy = (value.instructions ?? []).filter((l) => l.trim());
  // Written here: the step's own file, or typed instruction lines from before.
  const writing =
    value.description !== undefined ||
    owned ||
    (!value.file && legacy.length > 0);
  const text = writing
    ? (value.description ??
      (owned ? descriptionFromPrompt(info?.text) : legacy.join("\n")))
    : "";
  const ownPath = owned
    ? value.file!
    : processId === "new-process"
      ? "instructions/… (with the process)"
      : `instructions/${processId}/…`;
  const nothing = !writing && !value.file;
  const writeOwn = (initial = "") => {
    const next: LifecycleTransition = { ...value, description: initial };
    if (!owned) {
      delete next.file;
      delete next.summary;
    }
    onChange(next);
    setTab("file");
  };
  const follow = (file: string) => {
    const next: LifecycleTransition = { ...value, file };
    delete next.description;
    if (file !== value.file) delete next.summary;
    onChange(next);
    setTab("summary");
  };

  async function openFolder() {
    setReveal("");
    const response = await fetch(
      `/api/step-file/reveal?company=${encodeURIComponent(companyId)}&path=${encodeURIComponent(value.file ?? "")}`,
      { method: "POST" },
    ).catch(() => null);
    if (!response?.ok)
      setReveal("Couldn't open the folder on this computer. Copy the path from the chip to find it.");
  }

  const chip = (
    <button
      type="button"
      className="aw-follows-chip"
      onClick={(e) => setMenu(e.currentTarget.getBoundingClientRect())}
    >
      {link ? <ExternalLink aria-hidden="true" /> : <FileText aria-hidden="true" />}
      <code>
        {link ? linkName(value.file!) : writing ? ownPath : (value.file ?? "Choose…")}
      </code>
      <ChevronDown aria-hidden="true" />
    </button>
  );
  const prompt = `Update the summary for "${referenceText(value.title)}" from its file ${value.file}`;

  return (
    <aside className="aw-how" data-finish="how">
      <div className="aw-how-head">
        <h3>
          <FileText aria-hidden="true" />
          How it's done
        </h3>
        <button type="button" className="element-close" aria-label="Close" onClick={onClose}>
          <X aria-hidden="true" />
        </button>
      </div>
      {!nothing && (
        <div className="aw-follows">
          <span className="aw-follows-label">Follows</span>
          {chip}
          {value.file && !link && !writing && (
            <button type="button" className="aw-quiet-button" onClick={openFolder}>
              <FolderOpen aria-hidden="true" />
              Open in folder
            </button>
          )}
        </div>
      )}
      {reveal && <p className="aw-note">{reveal}</p>}

      {nothing ? (
        <div className="aw-empty">
          <p>Nobody has written down how this is done.</p>
          <div>
            <button type="button" className="aw-dark-button" onClick={() => writeOwn()}>
              Write it
            </button>
            <button
              type="button"
              className="aw-quiet-button"
              onClick={(e) => setMenu(e.currentTarget.getBoundingClientRect())}
            >
              Link a file or page
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="aw-tabs" role="tablist" aria-label="How it's done">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "summary"}
              onClick={() => setTab("summary")}
            >
              Summary
            </button>
            {link ? (
              <a href={value.file!} target="_blank" rel="noreferrer" role="tab">
                Open link
                <ExternalLink aria-hidden="true" />
              </a>
            ) : (
              <button
                type="button"
                role="tab"
                aria-selected={tab === "file"}
                onClick={() => setTab("file")}
              >
                {writing ? "Write" : "File"}
                {info && !writing && <span> · {info.lines} lines</span>}
              </button>
            )}
          </div>

          {writing ? (
            tab === "file" ? (
              <div className="aw-write">
                <textarea
                  aria-label="What happens here?"
                  rows={12}
                  autoFocus={value.description === ""}
                  placeholder={
                    "One line per thing that happens, like you'd tell someone new.\nOpens the lead and checks the job details\nPrices it from the price list"
                  }
                  value={text}
                  onChange={(e) => onChange({ ...value, description: e.target.value })}
                />
                <p className="aw-note">
                  Saved as <code>{ownPath}</code> when you save the map.
                </p>
              </div>
            ) : (
              <>
                <Summary
                  lines={summaryLines(text)}
                  empty={
                    <button type="button" className="aw-quiet-button" onClick={() => setTab("file")}>
                      Write what happens
                    </button>
                  }
                />
                <Fresh tone="fresh">
                  <strong>It's the step's own file</strong> · each line is a point here, so it
                  can't go out of date.
                </Fresh>
              </>
            )
          ) : link ? (
            <>
              <Summary
                text={value.summary?.text}
                lines={value.summary?.points ?? []}
                empty={<span>No summary of this page yet.</span>}
              />
              <Fresh tone="none">
                <strong>Can't check automatically</strong>
                {value.summary?.on
                  ? ` · last checked ${day(value.summary.on)}${value.summary.by ? ` by ${value.summary.by}` : ""}`
                  : " · it's outside the folder"}
              </Fresh>
            </>
          ) : !info ? (
            <p className="aw-note aw-pending">
              Save to read this file. Workmap reads it from the folder when the map loads.
            </p>
          ) : tab === "file" ? (
            <div className="aw-file">
              <MarkdownView text={info.text} />
            </div>
          ) : (
            <>
              {info.summary === "stale" && (
                <div className="aw-stale" role="status">
                  <AlertTriangle aria-hidden="true" />
                  <div>
                    <strong>Out of date: the file changed after this summary</strong>
                    <p>
                      The summary below is from {day(value.summary?.on) || "an earlier version"} and
                      may be wrong. The step follows the file, not the summary.
                    </p>
                    <CopyPrompt text={prompt} label="Copy update request" />
                  </div>
                </div>
              )}
              <Summary
                text={value.summary?.text}
                lines={value.summary ? (value.summary.points ?? []) : info.steps}
                stale={info.summary === "stale"}
                empty={null}
              />
              {info.summary === "fresh" ? (
                <Fresh tone="fresh">
                  <strong>Matches the file</strong>
                  {value.summary?.on && ` · made from it on ${day(value.summary.on)}`}. You can't edit
                  the summary: change the file.
                </Fresh>
              ) : info.summary === "none" ? (
                <Fresh tone="none">
                  {info.steps.length
                    ? "Straight from the file's Process section, so it can't go out of date."
                    : `The file has ${info.lines} lines and no summary.`}
                  {!info.steps.length && <CopyPrompt text={prompt} label="Make one" />}
                </Fresh>
              ) : null}
            </>
          )}
        </>
      )}

      {menu && (
        <FollowsMenu
          anchor={menu}
          processId={processId}
          value={value}
          ownPath={ownPath}
          writing={writing}
          onOwn={() => {
            setMenu(null);
            writeOwn(text);
          }}
          onFollow={(file) => {
            setMenu(null);
            follow(file);
          }}
          onClose={() => setMenu(null)}
        />
      )}
    </aside>
  );
}

function Summary({
  text,
  lines,
  stale,
  empty,
}: {
  text?: string;
  lines: string[];
  stale?: boolean;
  empty: ReactNode;
}) {
  if (!text && !lines.length) return empty ? <div className="aw-summary aw-summary-empty">{empty}</div> : null;
  return (
    <div className="aw-summary" data-stale={stale || undefined}>
      {text && <p className="aw-summary-lede">{text}</p>}
      {lines.length > 0 && (
        <ul>
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Fresh({ tone, children }: { tone: "fresh" | "none"; children: ReactNode }) {
  return (
    <div className="aw-fresh" data-tone={tone}>
      {tone === "fresh" && <Check aria-hidden="true" />}
      <span>{children}</span>
    </div>
  );
}

/** Workmap can't run an AI: it hands over the request to paste. */
function CopyPrompt({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="aw-dark-button aw-copy"
      title={text}
      onClick={() =>
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        })
      }
    >
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {copied ? "Copied: paste it into your AI" : label}
    </button>
  );
}

/** The FOLLOWS chip's menu: the step's own file, what its agent or skill
 * follows, files other steps follow, or a pasted path or link. */
function FollowsMenu({
  anchor,
  processId,
  value,
  ownPath,
  writing,
  onOwn,
  onFollow,
  onClose,
}: {
  anchor: DOMRect;
  processId: string;
  value: LifecycleTransition;
  ownPath: string;
  writing: boolean;
  onOwn: () => void;
  onFollow: (file: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [onClose]);
  // What the step's agent or skill already follows.
  const skill = brain.tools.find((t) => t.id === value.ai && t.resourceType === "skill");
  const agent = brain.agents.find((a) => a.id === value.agent);
  const theirs = [
    skill?.source && { path: skill.source, note: `What ${skill.title} already follows` },
    agent?.source && { path: agent.source, note: `What ${agent.title} already follows` },
  ].filter(Boolean) as { path: string; note: string }[];
  // Files in the folder that steps already follow.
  const folder = useMemo(() => {
    const paths = new Set<string>();
    for (const files of Object.values(brain.stepFiles ?? {}))
      for (const f of Object.values(files))
        if (f.path && !f.path.startsWith(`instructions/${processId}/`)) paths.add(f.path);
    for (const t of brain.tools) if (t.resourceType === "skill" && t.source?.endsWith(".md")) paths.add(t.source);
    return [...paths].sort();
  }, [processId]);
  const q = query.trim();
  const match = (path: string) => !q || path.toLowerCase().includes(q.toLowerCase());
  const typed = q && (isLink(q) || /[/.]/.test(q)) && !folder.includes(q);
  const item = (path: string, note: string | undefined, checked: boolean, onClick: () => void, icon: ReactNode) => (
    <button key={path} type="button" className="card-menu-item aw-menu-item" data-checked={checked || undefined} onClick={onClick}>
      <span className="card-menu-icon">{icon}</span>
      <span className="card-menu-label">
        <code>{path}</code>
        {note && <small>{note}</small>}
      </span>
      {checked && <Check className="card-menu-tick" aria-hidden="true" />}
    </button>
  );
  return createPortal(
    <div
      ref={ref}
      className="card-menu aw-menu"
      role="menu"
      style={{
        left: Math.min(anchor.left, window.innerWidth - 340),
        top: Math.min(anchor.bottom + 6, window.innerHeight - 160),
      }}
    >
      <label className="card-menu-search">
        <Search aria-hidden="true" />
        <input
          autoFocus
          placeholder="Find a file, or paste a link…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && typed) {
              e.preventDefault();
              onFollow(q);
            }
          }}
        />
        {query && (
          <button type="button" aria-label="Clear" onClick={() => setQuery("")}>
            <X aria-hidden="true" />
          </button>
        )}
      </label>
      {typed &&
        item(q, isLink(q) ? "Follow this page" : "Follow this file", false, () => onFollow(q), isLink(q) ? <ExternalLink /> : <FileText />)}
      <div className="card-menu-section">Suggested</div>
      {item(ownPath, "This step's own file", writing, onOwn, <FileText />)}
      {theirs.filter((t) => match(t.path)).map((t) =>
        item(t.path, t.note, value.file === t.path, () => onFollow(t.path), <Bot />),
      )}
      {folder.filter(match).length > 0 && <div className="card-menu-section">In the folder</div>}
      {folder
        .filter(match)
        .slice(0, 30)
        .map((path) => item(path, undefined, value.file === path, () => onFollow(path), <FileText />))}
      <div className="card-menu-divider" />
      <button type="button" className="card-menu-item" onClick={onOwn}>
        <span className="card-menu-icon">
          <Plus aria-hidden="true" />
        </span>
        <span className="card-menu-label">Write a new one</span>
      </button>
    </div>,
    document.body,
  );
}
