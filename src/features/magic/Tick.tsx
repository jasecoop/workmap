// A count that rolls from its last known value to the current one, so a
// change made in the files (or on the page) is felt rather than swapped.
import { useEffect, useRef, useState } from "react";
import { local } from "./freshness";
import { reducedMotion } from "./motion";

const KEY = "workmap.magic.counts";
let counts: Record<string, number> | null = null;
function remembered() {
  if (!counts)
    try {
      counts = JSON.parse(local.get(KEY) ?? "{}");
    } catch {
      counts = {};
    }
  return counts!;
}
function remember(id: string, value: number) {
  const all = remembered();
  if (all[id] === value) return;
  all[id] = value;
  local.set(KEY, JSON.stringify(all));
}

export function Tick({ id, value }: { id: string; value: number }) {
  const [shown, setShown] = useState(() => {
    const previous = remembered()[id];
    return previous === undefined || reducedMotion() ? value : previous;
  });
  const from = useRef(shown);
  const [bump, setBump] = useState(false);
  useEffect(() => {
    remember(id, value);
    const start = from.current;
    if (start === value || reducedMotion()) {
      setShown(value);
      from.current = value;
      return;
    }
    setBump(true);
    const began = performance.now();
    const duration = Math.min(900, 300 + Math.abs(value - start) * 40);
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(start + (value - start) * eased);
      setShown(next);
      from.current = next;
      if (t < 1) frame = requestAnimationFrame(step);
      else setBump(false);
    };
    // Wait a beat so the eye is on the page before the number moves.
    const delay = window.setTimeout(() => {
      frame = requestAnimationFrame(step);
    }, 250);
    return () => {
      window.clearTimeout(delay);
      cancelAnimationFrame(frame);
    };
  }, [id, value]);
  return (
    <span className={`magic-tick ${bump ? "is-ticking" : ""}`}>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
