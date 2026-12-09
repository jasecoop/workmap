// Details shared by every process, whatever its definition stage: questions
// waiting for a person, and links from SIPOC suppliers and customers to the
// people, departments and tools they are.
const LINK_KEYS = ["person", "group", "tool"];
const DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/;

export function compileDetails(p, { people, groups, tools }) {
  const fail = (ok, message) => {
    if (!ok) throw new Error(`${p.source}: ${message}`);
  };
  const text = (v) => typeof v === "string" && v.trim().length > 0;
  for (const kind of ["suppliers", "customers"])
    for (const card of p.sipoc?.[kind] ?? []) {
      const links = LINK_KEYS.filter((k) => card[k] != null);
      fail(links.length <= 1, `${card.id} links to more than one item`);
      if (card.person != null)
        fail(people.some((x) => x.id === card.person), `unknown person ${card.person}`);
      if (card.group != null)
        fail(groups.some((x) => x.id === card.group), `unknown department ${card.group}`);
      if (card.tool != null)
        fail(tools.some((x) => x.id === card.tool), `unknown tool ${card.tool}`);
    }
  const questions = p.open_questions ?? [];
  fail(Array.isArray(questions), "open_questions must be a list");
  const ids = new Set();
  const open_questions = questions.map((q) => {
    fail(q && text(q.id) && text(q.question), "each open question needs an id and question");
    fail(!ids.has(q.id), `duplicate open question ${q.id}`);
    ids.add(q.id);
    if (q.for != null)
      fail(people.some((x) => x.id === q.for), `unknown person ${q.for} on question ${q.id}`);
    fail(q.answer == null || typeof q.answer === "string", `answer to ${q.id} must be text`);
    fail(
      q.answered_at == null || (typeof q.answered_at === "string" && DATE.test(q.answered_at)),
      `answered_at on ${q.id} must be a date`,
    );
    return {
      id: q.id,
      question: q.question,
      for: q.for ?? null,
      answer: q.answer ?? "",
      answered_at: q.answered_at ?? null,
    };
  });
  return { open_questions };
}
