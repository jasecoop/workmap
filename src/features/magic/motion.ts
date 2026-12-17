import { session } from "./freshness";

// Where the last map sat, so the next one can zoom in or out from it.
export const DEPTH = "workmap.magic.depth";

// Small helpers shared by the magic moments. Every moment has an instant
// fallback when the person prefers reduced motion.
export const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Add a class for a moment, then take it away so it can play again later.
export function flash(
  element: Element | null | undefined,
  className: string,
  ms: number,
) {
  if (!element || reducedMotion()) return;
  element.classList.remove(className);
  // Restart the animation if it is already running.
  void (element as HTMLElement).offsetWidth;
  element.classList.add(className);
  window.setTimeout(() => element.classList.remove(className), ms);
}

// Nodes glide to their new places instead of jumping (for Tidy and Undo).
export const glide = (stage: Element | null | undefined) =>
  flash(stage, "magic-glide", 700);

// Tell the notice layer something worth a line happened.
export function announce(detail: {
  kind: "complete" | "info";
  title: string;
  text?: string;
}) {
  window.dispatchEvent(new CustomEvent("workmap:notice", { detail }));
}

// True the first time this page load asks about a key in this session, so a
// reveal plays once per session (and the same answer is kept for the load).
const firstViews = new Map<string, boolean>();
export function firstView(key: string) {
  if (!firstViews.has(key))
    firstViews.set(
      key,
      (() => {
        try {
          const stored = `workmap.magic.revealed.${key}`;
          const first = !sessionStorage.getItem(stored);
          sessionStorage.setItem(stored, "1");
          return first;
        } catch {
          return false;
        }
      })(),
    );
  return firstViews.get(key)!;
}

// Fade the map (or the Workmaps home) out, then go to the next one, which
// draws itself in. Without a map on screen, or with reduced motion, go now.
let leaving = false;
export const LEAVE_MS = 200;
export function leaveMap(go: () => void) {
  const target = document.querySelector(
    ".process-map-stage .react-flow, .workspace-home",
  );
  if (!target || reducedMotion()) return go();
  if (leaving) return;
  leaving = true;
  target.classList.add("magic-leave");
  // Leaving the home counts as the top: the map it opens zooms in.
  if (target.classList.contains("workspace-home"))
    session.set(
      DEPTH,
      JSON.stringify({ scope: "home", depth: 0, at: Date.now() }),
    );
  window.setTimeout(() => {
    leaving = false;
    go();
    // The next map clears this when it arrives; this is the fallback for a
    // page that stays (for example, a link to the map already open).
    window.setTimeout(() => target.classList.remove("magic-leave"), 400);
  }, LEAVE_MS);
}

// Links to another map fade the current one out first.
export function fadeMapLinks() {
  const click = (event: MouseEvent) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = (event.target as Element | null)?.closest?.("a[href]");
    const href = link?.getAttribute("href") ?? "";
    if (
      !link ||
      link.getAttribute("target") ||
      !/^#\/processes(\/|$)/.test(href) ||
      href === window.location.hash ||
      href === "#/processes/new" ||
      !document.querySelector(".process-map-stage .react-flow, .workspace-home")
    )
      return;
    event.preventDefault();
    leaveMap(() => window.location.assign(href));
  };
  document.addEventListener("click", click);
  return () => document.removeEventListener("click", click);
}
