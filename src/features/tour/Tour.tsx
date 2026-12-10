// The first-visit tour of Work Maps (Paper: "Workmap · first-visit tour").
// It dims the app and walks through five steps; three of them light up part
// of the screen with a card pointing at it. It opens once after onboarding
// ("Open your Workmap" leaves it pending) and again from "Take the tour".
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { companies, companyId, companyName } from "@/lib/brain";
import {
  padRect,
  placeCard,
  stepBody,
  tourEvent,
  tourSteps,
  unionRect,
  type Placement,
  type Rect,
  type TourStep,
} from "./tour-model";
import { readTourState, writeTourState } from "./tour-store";
import "./tour.css";

// The first match of a selector that's on screen.
function onScreen(selector: string): Rect | null {
  for (const el of document.querySelectorAll(selector)) {
    const r = el.getBoundingClientRect();
    if (
      r.width > 0 &&
      r.height > 0 &&
      r.bottom > 0 &&
      r.right > 0 &&
      r.top < window.innerHeight &&
      r.left < window.innerWidth
    ) {
      // Only the part inside the window, so a card half off the map still
      // gets a pointer the person can see.
      const top = Math.max(r.top, 8);
      const left = Math.max(r.left, 8);
      const bottom = Math.min(r.bottom, window.innerHeight - 8);
      const right = Math.min(r.right, window.innerWidth - 8);
      return { top, left, width: right - left, height: bottom - top };
    }
  }
  return null;
}
function areaOf(step: TourStep): Rect | null {
  if (!step.target) return null;
  const first = onScreen(step.target);
  if (!first) return null;
  const rest = (step.alsoTarget ?? []).map(onScreen).filter((r) => r !== null);
  return padRect(unionRect([first, ...rest])!, 6);
}
const same = (a: Rect | null, b: Rect | null) =>
  a === b ||
  (!!a &&
    !!b &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5);

export function Tour({ path }: { path: string }) {
  const onMap = path === "/processes";
  const [index, setIndex] = useState<number | null>(null);

  // Open when Work Maps shows with the tour pending.
  useEffect(() => {
    const check = () => {
      if (onMap && readTourState() === "pending") setIndex((i) => i ?? 0);
    };
    check();
    window.addEventListener(tourEvent, check);
    return () => window.removeEventListener(tourEvent, check);
  }, [onMap]);
  // Leaving Work Maps (a link in the dim can't be clicked, but the browser's
  // back button can) closes it without marking it seen.
  const [wasOnMap, setWasOnMap] = useState(onMap);
  if (wasOnMap !== onMap) {
    setWasOnMap(onMap);
    if (!onMap) setIndex(null);
  }

  const close = useCallback(() => {
    writeTourState("seen");
    setIndex(null);
  }, []);

  if (index === null || !onMap) return null;
  return createPortal(
    <TourStepView
      key={index}
      index={index}
      onBack={() => setIndex(Math.max(0, index - 1))}
      onNext={() =>
        index < tourSteps.length - 1 ? setIndex(index + 1) : close()
      }
      onClose={close}
    />,
    document.body,
  );
}

function TourStepView({
  index,
  onBack,
  onNext,
  onClose,
}: {
  index: number;
  onBack: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const step = tourSteps[index];
  const last = index === tourSteps.length - 1;
  const company =
    companies.find((c) => c.id === companyId)?.name ?? companyName;
  const card = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<Rect | null>(() => areaOf(step));
  const [place, setPlace] = useState<Placement | null>(null);

  // Follow the lit-up area while the map pans and the window resizes.
  useEffect(() => {
    if (!step.target) return;
    let frame = 0;
    const follow = () => {
      setArea((a) => {
        const next = areaOf(step);
        return same(a, next) ? a : next;
      });
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useLayoutEffect(() => {
    if (!area || !card.current) return setPlace(null);
    setPlace(
      placeCard(
        area,
        { width: card.current.offsetWidth, height: card.current.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      ),
    );
  }, [area]);

  // Keys: Esc closes, arrows move between steps. Focus goes to the card.
  useEffect(() => {
    card.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") onNext();
      else if (e.key === "ArrowLeft" && index > 0) onBack();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onBack, onNext, onClose]);

  const pointing = !!area;
  const titleId = `tour-title-${step.id}`;
  return (
    <div className="tour" data-pointing={pointing || undefined}>
      {/* Clicking the dim closes the tour, as Esc does. */}
      <div className="tour-dim" onClick={onClose} aria-hidden="true" />
      {area && (
        <div
          className="tour-spot"
          aria-hidden="true"
          style={{
            top: area.top,
            left: area.left,
            width: area.width,
            height: area.height,
          }}
        />
      )}
      <div
        ref={card}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-kind={pointing ? "step" : "centre"}
        data-side={place?.side}
        style={
          pointing
            ? {
                top: place?.top ?? area.top,
                left: place?.left ?? area.left + area.width + 18,
                visibility: place ? undefined : "hidden",
                ["--tour-arrow" as string]: `${place?.arrow ?? 24}px`,
              }
            : undefined
        }
      >
        {!pointing && step.picture === "squares" && <SquaresPicture />}
        {!pointing && step.picture === "chat" && <ChatPicture />}
        <div className="tour-words">
          <h2 id={titleId}>{step.title}</h2>
          <p>{stepBody(step, company)}</p>
        </div>
        <div className="tour-footer">
          <ol className="tour-dots" aria-label={`Step ${index + 1} of ${tourSteps.length}`}>
            {tourSteps.map((s, i) => (
              <li key={s.id} data-current={i === index || undefined} />
            ))}
          </ol>
          <div className="tour-actions">
            {index === 0 ? (
              <button type="button" className="tour-quiet" onClick={onClose}>
                Skip tour
              </button>
            ) : (
              <button type="button" className="tour-quiet" onClick={onBack}>
                Back
              </button>
            )}
            <button type="button" className="tour-next" onClick={onNext}>
              {index === 0
                ? "Show me around →"
                : last
                  ? "Start exploring"
                  : "Next →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SquaresPicture() {
  const colors = ["#D97706", "#C2410C", "#2563EB", "#16A34A"];
  return (
    <div className="tour-picture tour-squares" aria-hidden="true">
      {colors.map((c, i) => (
        <span key={c} className="tour-square-pair">
          {i > 0 && <i />}
          <b style={{ background: c }} />
        </span>
      ))}
    </div>
  );
}

function ChatPicture() {
  return (
    <div className="tour-picture tour-chat" aria-hidden="true">
      <p className="tour-chat-you">Draft this week’s café invoices</p>
      <p className="tour-chat-check">
        <b />
        Checked your Workmap · Get paid
      </p>
      <p className="tour-chat-ai">
        Priya sends these from Xero on Fridays, 14-day terms. Here are the
        drafts for her to check.
      </p>
    </div>
  );
}
