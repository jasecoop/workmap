// Short codes for the nodes on a map (Paper: "Workmap · node codes & on-card
// editing", ⑧): A for an action (reviews too), S for a state, D for a
// decision, T for a trigger, then a number. Codes are unique within one map
// (one container), given once and never reused, so "A4" keeps meaning the
// same step when steps move or others are removed.

export const CODE_PATTERN = /^[ASDT][1-9]\d*$/;

const LISTS = [
  ["starts", "T"],
  ["states", "S"],
  ["transitions", "A"],
  ["decisions", "D"],
];

/** The highest number already used for a letter in this map. Removed nodes
 * leave a gap: their number is not handed out again while a higher one
 * exists, and `last_codes` remembers the highest ever given. */
function highest(container, letter, list) {
  const used = (container[list] ?? [])
    .map((item) => item.code)
    .filter((code) => typeof code === "string" && code[0] === letter)
    .map((code) => Number(code.slice(1)));
  return Math.max(0, container.last_codes?.[letter] ?? 0, ...used);
}

/** The map with a code on every start, state, action and decision. Nodes
 * that already have a valid code keep it; new ones get the next number in
 * the order they're listed. Duplicates (e.g. from a copied node) are
 * renumbered after the first. */
export function assignCodes(container) {
  const next = { ...container };
  const last = { ...(container.last_codes ?? {}) };
  for (const [list, letter] of LISTS) {
    if (!container[list]) continue;
    let n = highest(container, letter, list);
    const seen = new Set();
    next[list] = container[list].map((item) => {
      const valid =
        typeof item.code === "string" &&
        CODE_PATTERN.test(item.code) &&
        item.code[0] === letter &&
        !seen.has(item.code);
      if (valid) {
        seen.add(item.code);
        return item;
      }
      n += 1;
      const code = `${letter}${n}`;
      seen.add(code);
      return { ...item, code };
    });
    if (n > 0) last[letter] = Math.max(last[letter] ?? 0, n);
  }
  if (Object.keys(last).length) next.last_codes = last;
  return next;
}

/** Codes for display, by the node's map id (state:…, transition:…,
 * decision:…, start:…). Nodes not saved with a code yet get the code they
 * will be given on save. */
export function codesOf(container) {
  const coded = assignCodes(container);
  const codes = new Map();
  for (const s of coded.starts ?? []) codes.set(`start:${s.id}`, s.code);
  for (const s of coded.states ?? []) codes.set(`state:${s.value}`, s.code);
  for (const t of coded.transitions ?? []) codes.set(`transition:${t.id}`, t.code);
  for (const d of coded.decisions ?? []) codes.set(`decision:${d.id}`, d.code);
  return codes;
}
