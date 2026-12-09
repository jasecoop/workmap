// How each step on a process map is done, and how automated a process is.
//
// A step (a lifecycle transition) is manual, AI-assisted or automated. Its
// `automation` field says which; without it, an automatic step counts as
// automated and anything else as manual. `automation_potential` says what it
// could become. External changes (made in another tool) aren't steps anyone
// does here, so they're left out of the counts and scores.

export const LEVELS = ["manual", "assisted", "automated"];

export const LEVEL_LABELS = {
  manual: "Manual",
  assisted: "AI-assisted",
  automated: "Automated",
};

// How much each level counts towards a score.
const WEIGHT = { manual: 0, assisted: 0.5, automated: 1 };

/** How this step is done today. */
export function levelOf(step) {
  if (LEVELS.includes(step.automation)) return step.automation;
  return step.trigger === "automatic" ? "automated" : "manual";
}

/** What this step could become: its potential, never below where it is now. */
export function potentialOf(step) {
  const now = levelOf(step);
  const could = step.automation_potential;
  return LEVELS.includes(could) && LEVELS.indexOf(could) > LEVELS.indexOf(now)
    ? could
    : now;
}

/** True for a step that counts: something a person or an agent does. */
export function isCountedStep(step) {
  return step.trigger !== "external";
}

/** Whether a step matches a map filter: all, left (to automate) or automated. */
export function matchesFilter(step, filter) {
  if (filter === "left") return levelOf(step) !== "automated";
  if (filter === "automated") return levelOf(step) === "automated";
  return true;
}

/**
 * Counts and scores for a list of steps. Scores are whole percentages:
 * manual counts 0, AI-assisted half, automated in full.
 */
export function automationSummary(steps) {
  const counted = steps.filter(isCountedStep);
  const counts = { manual: 0, assisted: 0, automated: 0 };
  let now = 0;
  let possible = 0;
  for (const step of counted) {
    counts[levelOf(step)]++;
    now += WEIGHT[levelOf(step)];
    possible += WEIGHT[potentialOf(step)];
  }
  const total = counted.length;
  const percent = (value) => (total ? Math.round((value / total) * 100) : 0);
  return {
    total,
    counts,
    left: counts.manual + counts.assisted,
    score: percent(now),
    potential: percent(possible),
  };
}

/** Every step in a process's map, including its subprocesses. */
export function processSteps(lifecycle) {
  return (lifecycle?.containers ?? []).flatMap((c) => c.transitions ?? []);
}
