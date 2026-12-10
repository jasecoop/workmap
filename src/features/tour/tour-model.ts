// The first-visit tour of Work Maps (Paper: "Workmap · first-visit tour").
// Five steps: two centred cards and three that light up part of the screen.
// It opens once, when someone leaves onboarding with "Open your Workmap", and
// again whenever they choose "Take the tour".

export type TourPicture = "squares" | "chat";

export type TourStep = {
  id: string;
  title: string;
  /** `{company}` is replaced with the company's name. */
  body: string;
  /** What to light up: a CSS selector (its first match on screen). With no
   * target, or nothing on screen, the step is a centred card. */
  target?: string;
  /** More selectors lit up with the target, as one area. */
  alsoTarget?: string[];
  picture?: TourPicture;
};

export const tourSteps: TourStep[] = [
  {
    id: "welcome",
    title: "This is your Workmap",
    body: "It maps how {company} works: your processes, who does them and the tools they use.",
    picture: "squares",
  },
  {
    id: "processes",
    title: "Your processes",
    body: "Each card is one process. Click it to see the steps inside, or zoom out to see them all.",
    target: '.react-flow__node[data-id^="reference:"]',
  },
  {
    id: "resources",
    title: "What your processes use",
    body: "The records you keep, and the people, tools and skills that do the work.",
    target: '[data-tour="blocks"]',
    alsoTarget: ['[data-tour="resources"]'],
  },
  {
    id: "ai",
    title: "Your AI reads it first",
    body: "When you chat to Claude, or any AI agent, about your business, it checks your Workmap for context. So it does things your way.",
    picture: "chat",
  },
  {
    id: "keep-up-to-date",
    title: "Keep it up to date",
    body: "Add processes and resources as things change. The better your map, the better your AI does the work.",
    target: '[data-tour="new-workflow"]',
  },
];

export const stepBody = (step: TourStep, company: string) =>
  step.body.replaceAll("{company}", company || "your business");

// "pending": show it on the next visit to Work Maps. "seen": skipped or
// finished, so don't show it again on its own.
export type TourState = "pending" | "seen";
export const tourKey = (company: string) => `workmap:tour:${company}`;
export const tourEvent = "workmap:tour";

export type Rect = { top: number; left: number; width: number; height: number };
export type Side = "right" | "left" | "bottom" | "top";
export type Placement = { top: number; left: number; side: Side; arrow: number };

/** One box around several areas. */
export function unionRect(rects: Rect[]): Rect | null {
  const shown = rects.filter((r) => r.width > 0 && r.height > 0);
  if (!shown.length) return null;
  const top = Math.min(...shown.map((r) => r.top));
  const left = Math.min(...shown.map((r) => r.left));
  const bottom = Math.max(...shown.map((r) => r.top + r.height));
  const right = Math.max(...shown.map((r) => r.left + r.width));
  return { top, left, width: right - left, height: bottom - top };
}

/** Grow a rect by `pad` on every side. */
export const padRect = (r: Rect, pad: number): Rect => ({
  top: r.top - pad,
  left: r.left - pad,
  width: r.width + pad * 2,
  height: r.height + pad * 2,
});

/**
 * Where the step card goes next to the lit-up area: to the right if it fits,
 * then below, to the left, above. It stays `margin` inside the window, and
 * `arrow` is the pointer's offset along the card's edge facing the area.
 */
export function placeCard(
  target: Rect,
  card: { width: number; height: number },
  view: { width: number; height: number },
  gap = 18,
  margin = 12,
): Placement {
  const clamp = (n: number, min: number, max: number) =>
    Math.max(min, Math.min(max, n));
  const fits: Record<Side, boolean> = {
    right: target.left + target.width + gap + card.width + margin <= view.width,
    bottom: target.top + target.height + gap + card.height + margin <= view.height,
    left: target.left - gap - card.width - margin >= 0,
    top: target.top - gap - card.height - margin >= 0,
  };
  const side = (["right", "bottom", "left", "top"] as Side[]).find(
    (s) => fits[s],
  ) ?? "bottom";
  const across = side === "right" || side === "left";
  // Line the card up with the top (or left) of the area, nudged in to fit.
  const top = across
    ? clamp(target.top, margin, view.height - card.height - margin)
    : side === "bottom"
      ? target.top + target.height + gap
      : target.top - gap - card.height;
  const left = across
    ? side === "right"
      ? target.left + target.width + gap
      : target.left - gap - card.width
    : clamp(
        target.left + target.width / 2 - card.width / 2,
        margin,
        view.width - card.width - margin,
      );
  // Point at the middle of the area, kept off the card's rounded corners.
  const arrow = across
    ? clamp(
        Math.min(target.top + target.height / 2, target.top + 40) - top,
        24,
        card.height - 24,
      )
    : clamp(target.left + target.width / 2 - left, 24, card.width - 24);
  return { top, left, side, arrow };
}
