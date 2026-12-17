// One quiet notice area for the whole app: where a save went, what changed in
// the files since the last look, a greeting after time away, and the
// one-off "Workmap complete" moment.
import { useEffect, useState } from "react";
import { CircleCheck, FileText, Sparkles, Route, X } from "lucide-react";
import { freshness, local, session, summarise, watchSaves } from "./freshness";
import { fadeMapLinks } from "./motion";
import "./magic.css";

watchSaves();

type Notice = {
  id: number;
  kind: "saved" | "updated" | "greeting" | "complete" | "info";
  title: string;
  lines: string[];
  files?: string[];
  ms: number;
};
const LAST_ACTIVE = "workmap.magic.last-active";
const GREETED = "workmap.magic.greeted";
const AWAY = 30 * 60 * 1000;

export function greeting(date = new Date()) {
  const hour = date.getHours();
  return hour < 5
    ? "Working late"
    : hour < 12
      ? "Good morning"
      : hour < 18
        ? "Good afternoon"
        : "Good evening";
}

let nextId = 1;
function initialNotices(): Notice[] {
  const fresh = freshness();
  const notices: Notice[] = [];
  const summary = summarise(fresh);
  const lastActive = Number(local.get(LAST_ACTIVE) ?? 0);
  const returning =
    !session.get(GREETED) && lastActive > 0 && Date.now() - lastActive > AWAY;
  if (fresh.saved)
    notices.push({
      id: nextId++,
      kind: "saved",
      title: "Saved to your files",
      lines: [],
      files: fresh.saved,
      ms: 4200,
    });
  if (returning) {
    session.set(GREETED, "1");
    notices.push({
      id: nextId++,
      kind: "greeting",
      title: greeting(),
      lines: summary.total
        ? [
            "Since you were last here:",
            ...summary.lines,
            ...(summary.more ? [`and ${summary.more} more`] : []),
          ]
        : ["Everything is as you left it."],
      ms: summary.total ? 9000 : 4500,
    });
  } else if (summary.total && !fresh.saved)
    notices.push({
      id: nextId++,
      kind: "updated",
      title: "Updated from your files",
      lines: [
        ...summary.lines,
        ...(summary.more ? [`and ${summary.more} more`] : []),
      ],
      ms: 7000,
    });
  return notices;
}

const icons = {
  saved: CircleCheck,
  updated: Sparkles,
  greeting: Sparkles,
  complete: Route,
  info: Sparkles,
};

export function MagicLayer() {
  const [notices, setNotices] = useState<Notice[]>(initialNotices);
  useEffect(() => {
    const active = () => local.set(LAST_ACTIVE, String(Date.now()));
    active();
    const visibility = () => {
      if (document.visibilityState === "hidden") active();
    };
    const saved = (event: Event) => {
      const files = (event as CustomEvent<string[]>).detail;
      setNotices((current) => [
        ...current.filter((n) => n.kind !== "saved"),
        {
          id: nextId++,
          kind: "saved",
          title: "Saved to your files",
          lines: [],
          files,
          ms: 4200,
        },
      ]);
    };
    const notice = (event: Event) => {
      const { kind, title, text } = (
        event as CustomEvent<{
          kind: "complete" | "info";
          title: string;
          text?: string;
        }>
      ).detail;
      setNotices((current) => [
        ...current,
        { id: nextId++, kind, title, lines: text ? [text] : [], ms: 5200 },
      ]);
    };
    window.addEventListener("pagehide", active);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("workmap:saved", saved);
    window.addEventListener("workmap:notice", notice);
    const timer = window.setInterval(active, 60_000);
    const stopLinks = fadeMapLinks();
    return () => {
      window.removeEventListener("pagehide", active);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("workmap:saved", saved);
      window.removeEventListener("workmap:notice", notice);
      window.clearInterval(timer);
      stopLinks();
    };
  }, []);
  return (
    <div className="magic-notices" role="status" aria-live="polite">
      {notices.map((notice) => (
        <NoticeCard
          key={notice.id}
          notice={notice}
          onDone={() =>
            setNotices((current) => current.filter((n) => n.id !== notice.id))
          }
        />
      ))}
    </div>
  );
}

function NoticeCard({
  notice,
  onDone,
}: {
  notice: Notice;
  onDone: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => setLeaving(true), notice.ms);
    return () => window.clearTimeout(timer);
  }, [notice.ms, paused]);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onDone, 220);
    return () => window.clearTimeout(timer);
  }, [leaving, onDone]);
  const Icon = icons[notice.kind];
  const files = notice.files ?? [];
  return (
    <div
      className={`magic-notice magic-notice-${notice.kind} ${leaving ? "is-leaving" : ""}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <span className="magic-notice-icon" aria-hidden="true">
        <Icon size={15} />
      </span>
      <div className="magic-notice-body">
        <strong>{notice.title}</strong>
        {files.slice(0, 2).map((file) => (
          <code key={file} className="magic-notice-file">
            <FileText size={12} aria-hidden="true" />
            {file}
          </code>
        ))}
        {files.length > 2 && (
          <span className="magic-notice-more">and {files.length - 2} more</span>
        )}
        {notice.lines.map((line, i) => (
          <span key={i}>{line}</span>
        ))}
      </div>
      <button
        type="button"
        className="magic-notice-close"
        aria-label="Dismiss"
        onClick={() => setLeaving(true)}
      >
        <X size={13} />
      </button>
    </div>
  );
}
