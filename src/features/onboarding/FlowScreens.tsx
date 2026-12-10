// The mapping screens: the big steps (Paper 2A), who looks after each (2C),
// how well each is understood (3A) and describing one step (3B).
import { useEffect, useState, type CSSProperties, type DragEvent } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import AIChat, { type ChatMessage } from "@/components/kokonutui/ai-chat";
import {
  addDepartment,
  departmentChoices,
  addOtherProcess,
  addStep,
  askAbout,
  awaitingInsight,
  confidence,
  confidenceLabels,
  currentInsight,
  flowCopy,
  flowSuggestions,
  lowerFirst,
  latestInsight,
  mappedPercent,
  maxFlowSteps,
  moveStep,
  nextStepToDescribe,
  ownedCount,
  placeOwner,
  removeDepartment,
  removeStep,
  sendMessage,
  renameStep,
  squareState,
  setNote,
  storySentence,
  toggleOtherProcess,
  toggleOwner,
  type FlowStep,
  type FlowSuggestion,
  type Insights,
  type SquareState,
  type UsingFor,
} from "./flow-model";
import {
  detailId,
  detailStep,
  insightsOf,
  type Answers,
} from "./onboarding-model";
import { Title, usePending, type ScreenProps } from "./screens";
import "./flow-screens.css";

// One colour per step, in order, so a step keeps its colour on every screen.
const stepColours = [
  "#D97706",
  "#C2410C",
  "#2563EB",
  "#16A34A",
  "#7C3AED",
  "#0E7490",
  "#DB2777",
  "#475569",
];
export const stepColour = (i: number) => stepColours[i % stepColours.length];
const tone = (i: number) => ({ "--step": stepColour(i) }) as CSSProperties;

// Departments get colours from the same set, by position in the list.
const departmentColour = (departments: string[], name: string) => {
  const at = departments.findIndex((d) => d === name);
  return name === "Me" ? "#171717" : stepColours[(at + 2) % stepColours.length];
};

// Steps to offer when Claude Code suggested none.
const fallbackSuggestions: Record<UsingFor, FlowSuggestion[]> = {
  business: [
    { title: "Win customers" },
    { title: "Make or buy what you sell" },
    { title: "Deliver" },
    { title: "Get paid" },
  ],
  department: [
    { title: "Take in requests" },
    { title: "Plan the work" },
    { title: "Do the work" },
    { title: "Report back" },
  ],
  work: [
    { title: "Pick up new work" },
    { title: "Plan it" },
    { title: "Do it" },
    { title: "Hand it over" },
  ],
  project: [
    { title: "Kick off" },
    { title: "Plan" },
    { title: "Build" },
    { title: "Launch" },
  ],
};

function Meter({ level }: { level: number }) {
  return (
    <span className="onb-meter" data-level={level} aria-hidden="true">
      {[1, 2, 3, 4].map((n) => (
        <span key={n} data-on={n <= level || undefined} />
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------
// 2A · The big steps

export function FlowScreen({
  answers,
  update,
  heading,
  profile,
  setPending,
}: ScreenProps) {
  const copy = flowCopy(answers.usingFor, answers.name);
  const [draft, setDraft] = useState("");
  const flow = answers.flow;
  const setFlow = (next: FlowStep[]) => update({ flow: next });
  const addOwn = () => {
    setFlow(addStep(flow, draft));
    setDraft("");
  };
  usePending(setPending, draft, () => ({ flow: addStep(flow, draft) }), addOwn);
  const suggested = profile?.suggestedFlow?.length
    ? profile.suggestedFlow
    : fallbackSuggestions[answers.usingFor];
  const suggestions = flowSuggestions(flow, suggested).slice(0, 5);
  const sentence = storySentence(answers.usingFor, answers.name, flow);
  return (
    <>
      <Title heading={heading} title={copy.title} help={copy.help} />
      <ol className="onb-track" aria-label="Big steps">
        {flow.map((step, i) => (
          <li key={step.id} className="onb-card" style={tone(i)}>
            <div className="onb-card-top">
              <span className="onb-card-n" aria-hidden="true">
                {i + 1}
              </span>
              <span className="onb-card-tools">
                <button
                  type="button"
                  aria-label={`Move ${step.title} earlier`}
                  disabled={i === 0}
                  onClick={() => setFlow(moveStep(flow, step.id, -1))}
                >
                  <ArrowLeft size={13} />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${step.title} later`}
                  disabled={i === flow.length - 1}
                  onClick={() => setFlow(moveStep(flow, step.id, 1))}
                >
                  <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${step.title}`}
                  onClick={() => setFlow(removeStep(flow, step.id))}
                >
                  <X size={13} />
                </button>
              </span>
            </div>
            <div className="onb-card-text">
              <StepTitle
                step={step}
                index={i}
                onRename={(title) => setFlow(renameStep(flow, step.id, title))}
              />
              <textarea
                className="onb-card-note"
                aria-label={`Note for step ${i + 1}`}
                placeholder="Add a note (optional)"
                value={step.note}
                rows={1}
                maxLength={80}
                onChange={(e) =>
                  setFlow(
                    setNote(flow, step.id, e.target.value.replace(/\n/g, "")),
                  )
                }
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              />
            </div>
          </li>
        ))}
        {flow.length < maxFlowSteps && (
          <li
            className="onb-card"
            data-add
            data-typing={draft ? true : undefined}
          >
            {/* The whole card focuses the field, so a click anywhere adds. */}
            <label>
              <Plus size={18} aria-hidden="true" />
              <input
                aria-label="Add a step"
                placeholder={flow.length ? "Add a step" : "Your first step"}
                value={draft}
                maxLength={60}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => draft.trim() && addOwn()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    addOwn();
                  } else if (e.key === "Escape") setDraft("");
                }}
              />
              <small>{draft ? "Press Enter to add" : "Click to type"}</small>
            </label>
          </li>
        )}
      </ol>
      {suggestions.length > 0 && flow.length < maxFlowSteps && (
        <div className="onb-suggest">
          <span>
            {profile?.suggestedFlow?.length
              ? "Did we miss one? Claude spotted these."
              : "Not sure where to start? Try these."}
          </span>
          <div>
            {suggestions.map((s) => (
              <button
                key={s.title}
                type="button"
                className="onb-chip"
                onClick={() => setFlow(addStep(flow, s.title, s.note))}
              >
                <Plus size={13} aria-hidden="true" />
                {s.title}
              </button>
            ))}
          </div>
        </div>
      )}
      {sentence && (
        <div className="onb-sentence" aria-live="polite">
          <span>In one sentence</span>
          <p>
            {flowCopy(answers.usingFor, answers.name).subject}{" "}
            {flow.map((s, i) => (
              <span key={s.id}>
                <strong style={tone(i)}>{lowerFirst(s.title)}</strong>
                {i < flow.length - 2
                  ? ", "
                  : i === flow.length - 2
                    ? " and "
                    : "."}
              </span>
            ))}
          </p>
        </div>
      )}
    </>
  );
}

// The step's name, edited in place.
function StepTitle({
  step,
  index,
  onRename,
}: {
  step: FlowStep;
  index: number;
  onRename: (title: string) => void;
}) {
  const [value, setValue] = useState(step.title);
  return (
    <textarea
      className="onb-card-title"
      aria-label={`Step ${index + 1}`}
      value={value}
      rows={1}
      maxLength={60}
      onChange={(e) => setValue(e.target.value.replace(/\n/g, ""))}
      onBlur={() => (value.trim() ? onRename(value) : setValue(step.title))}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          (e.target as HTMLTextAreaElement).blur();
        }
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Your departments: who's in the business, before placing them on steps.

export function DepartmentsScreen({
  answers,
  update,
  heading,
  profile,
  setPending,
}: ScreenProps) {
  const copy = flowCopy(answers.usingFor, answers.name);
  const { departments, flow } = answers;
  const [draft, setDraft] = useState("");
  const choices = departmentChoices(
    answers.usingFor,
    departments,
    profile?.suggestedDepartments ?? [],
  );
  const addOwn = () => {
    update({ departments: addDepartment(departments, draft) });
    setDraft("");
  };
  usePending(
    setPending,
    draft,
    () => ({ departments: addDepartment(departments, draft) }),
    addOwn,
  );
  return (
    <>
      <Title
        heading={heading}
        title={copy.departments}
        help={copy.departmentsHelp}
      />
      <div className="onb-tray-items" role="group" aria-label="Departments">
        {choices.map((d) => {
          const ticked = departments.includes(d);
          return (
            <button
              key={d}
              type="button"
              role="checkbox"
              aria-checked={ticked}
              className="onb-sticker"
              data-choice
              onClick={() =>
                update(
                  ticked
                    ? removeDepartment(departments, flow, d)
                    : { departments: addDepartment(departments, d) },
                )
              }
            >
              <span className="onb-check" aria-hidden="true">
                {ticked && <Check size={10} strokeWidth={3.5} />}
              </span>
              {d}
            </button>
          );
        })}
        <label className="onb-sticker" data-add data-editing>
          <Plus size={14} aria-hidden="true" />
          <input
            aria-label={`Add a ${copy.teamWord}`}
            placeholder={`Add a ${copy.teamWord}`}
            value={draft}
            maxLength={40}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => draft.trim() && addOwn()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addOwn();
              }
            }}
          />
        </label>
      </div>
      <p className="onb-quiet">
        {departments.length
          ? `${departments.length} ticked. Next, you’ll put them on your steps.`
          : "Tick at least one, even if it’s just you."}
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// 2C · Who looks after each step

const dragType = "application/x-workmap-department";

export function OwnersScreen({ answers, update, heading }: ScreenProps) {
  const copy = flowCopy(answers.usingFor, answers.name);
  const { flow, departments } = answers;
  // A department picked up by tapping, to place by tapping a step.
  const [held, setHeld] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const drop = (id: string, department: string) => {
    update({ flow: placeOwner(flow, id, department) });
    setHeld(null);
    setOver(null);
  };
  const onDrop = (id: string) => (e: DragEvent) => {
    e.preventDefault();
    const department = e.dataTransfer.getData(dragType);
    if (department) drop(id, department);
  };
  const add = () => {
    const name = draft.trim();
    if (name) update({ departments: addDepartment(departments, name) });
    setDraft("");
    setAdding(false);
  };
  const owned = ownedCount(flow);
  return (
    <>
      <Title heading={heading} title={copy.owners} help={copy.ownersHelp} />
      <div className="onb-lanes">
        {flow.map((step, i) => (
          <div key={step.id} className="onb-lane" style={tone(i)}>
            <div className="onb-lane-head">
              <span>{i + 1}</span>
              <strong>{step.title}</strong>
            </div>
            <div
              className="onb-lane-drop"
              data-empty={!step.owners.length || undefined}
              data-over={over === step.id || undefined}
              data-ready={held ? true : undefined}
              role={held ? "button" : undefined}
              tabIndex={held ? 0 : undefined}
              aria-label={held ? `Put ${held} on ${step.title}` : undefined}
              onClick={() => held && drop(step.id, held)}
              onKeyDown={(e) => {
                if (held && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  drop(step.id, held);
                }
              }}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(dragType)) return;
                e.preventDefault();
                setOver(step.id);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={onDrop(step.id)}
            >
              {step.owners.map((o, k) => (
                <button
                  key={o}
                  type="button"
                  className="onb-sticker"
                  data-placed
                  style={
                    { "--tilt": `${k % 2 ? 1.5 : -1.5}deg` } as CSSProperties
                  }
                  aria-label={`Take ${o} off ${step.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    update({ flow: toggleOwner(flow, step.id, o) });
                  }}
                >
                  <span
                    className="onb-dot"
                    style={{ background: departmentColour(departments, o) }}
                  />
                  <span className="onb-sticker-name">{o}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              ))}
              {!step.owners.length && (
                <span className="onb-lane-hint">
                  {held ? `Tap to add ${held}` : `Drop a ${copy.teamWord} here`}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="onb-tray">
        <div className="onb-tray-head">
          <strong>
            {answers.usingFor === "work" ? "People" : "Your departments"}
          </strong>
          <span>
            {owned} of {flow.length}{" "}
            {flow.length === 1 ? "step has" : "steps have"} an owner
          </span>
        </div>
        <div className="onb-tray-items">
          {departments.map((d) => (
            <span key={d} className="onb-sticker-wrap">
              <button
                type="button"
                className="onb-sticker"
                draggable
                aria-pressed={held === d}
                onDragStart={(e) => {
                  e.dataTransfer.setData(dragType, d);
                  e.dataTransfer.effectAllowed = "copy";
                  setHeld(null);
                }}
                onClick={() => setHeld(held === d ? null : d)}
              >
                <span
                  className="onb-dot"
                  style={{ background: departmentColour(departments, d) }}
                />
                {d}
              </button>
              <button
                type="button"
                className="onb-sticker-remove"
                aria-label={`Remove ${d}`}
                onClick={() => {
                  update(removeDepartment(departments, flow, d));
                  if (held === d) setHeld(null);
                }}
              >
                <X size={11} />
              </button>
            </span>
          ))}
          {adding ? (
            <span className="onb-sticker" data-add data-editing>
              <Plus size={14} aria-hidden="true" />
              <input
                autoFocus
                aria-label={`New ${copy.teamWord}`}
                placeholder="e.g. Kitchen"
                value={draft}
                maxLength={40}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={add}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add();
                  } else if (e.key === "Escape") {
                    setDraft("");
                    setAdding(false);
                  }
                }}
              />
            </span>
          ) : (
            <button
              type="button"
              className="onb-sticker"
              data-add
              onClick={() => setAdding(true)}
            >
              <Plus size={14} aria-hidden="true" />
              New {copy.teamWord}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// 3A · How well do we know each step

export function DetailsScreen({
  answers,
  update,
  heading,
  profile,
  goTo,
}: ScreenProps) {
  const insights = insightsOf(profile);
  const { flow } = answers;
  const [skipped, setSkipped] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const percent = mappedPercent(flow, insights);
  const best =
    nextStepToDescribe(
      flow.filter((s) => !skipped.includes(s.id)),
      insights,
    ) ?? nextStepToDescribe(flow, insights);
  const name = answers.name.trim() || "your business";
  const others = answers.otherProcesses;
  const addOther = () => {
    update({ otherProcesses: addOtherProcess(others, draft) });
    setDraft("");
  };
  return (
    <>
      <div className="onb-details-head">
        <Title
          heading={heading}
          title={`How well do we know ${name}?`}
          help="The more we know, the better Claude can help. Pick a step to tell us more, or build now and fill in later."
        />
        <div className="onb-score" aria-label={`${percent}% mapped`}>
          <strong>{percent}%</strong>
          <span>mapped</span>
          <span className="onb-score-bar">
            <span style={{ width: `${percent}%` }} />
          </span>
        </div>
      </div>
      <ol className="onb-know" aria-label="Big steps">
        {flow.map((step, i) => {
          const level = confidence(step, insights);
          const insight = latestInsight(step, insights);
          const reading = awaitingInsight(step, insights);
          return (
            <li key={step.id} style={tone(i)}>
              <button
                type="button"
                className="onb-know-card"
                data-best={best?.id === step.id || undefined}
                onClick={() => goTo(detailStep(step.id))}
              >
                <span className="onb-know-top">
                  <span className="onb-know-n">Step {i + 1}</span>
                  <span
                    className="onb-know-owner"
                    data-missing={!step.owners.length || undefined}
                  >
                    {step.owners.join(" · ") || "No owner yet"}
                  </span>
                </span>
                <strong>{step.title}</strong>
                <Meter level={level} />
                <small data-clear={level === 4 || undefined}>
                  {reading
                    ? "Claude is reading…"
                    : confidenceLabels[level] +
                      (insight?.inside.length
                        ? ` · ${insight.inside.length} ${insight.inside.length === 1 ? "step" : "steps"} inside`
                        : "")}
                </small>
                <span className="onb-know-go">
                  {level === 4
                    ? "Review"
                    : best?.id === step.id
                      ? "Start here"
                      : "Tell us more"}
                  <ArrowRight size={14} aria-hidden="true" />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="onb-details-below">
        {best ? (
          <div className="onb-next-q">
            <span>Best next question · about 2 minutes</span>
            <p>{askAbout(flow, best.id, insights)}</p>
            <div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => goTo(detailStep(best.id))}
              >
                Answer it
              </Button>
              {flow.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  className="onb-next-q-skip"
                  onClick={() =>
                    setSkipped((s) =>
                      s.length + 1 >= flow.length ? [] : [...s, best.id],
                    )
                  }
                >
                  Ask me another
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="onb-next-q">
            <span>All clear</span>
            <p>
              We know every step well. Build your Workmap when you’re ready.
            </p>
          </div>
        )}
        <div className="onb-others">
          <div className="onb-tray-head">
            <strong>Other things you do regularly</strong>
            <span>We’ll map these too</span>
          </div>
          <div
            className="onb-others-list"
            role="group"
            aria-label="Other processes"
          >
            {others.map((p) => (
              <button
                key={p.title}
                type="button"
                role="checkbox"
                aria-checked={p.ticked}
                className="onb-other"
                onClick={() =>
                  update({
                    otherProcesses: toggleOtherProcess(others, p.title),
                  })
                }
              >
                <span className="onb-check" aria-hidden="true">
                  {p.ticked && <Check size={10} strokeWidth={3.5} />}
                </span>
                {p.title}
              </button>
            ))}
            <label className="onb-other" data-add>
              <Plus size={14} aria-hidden="true" />
              <input
                aria-label="Add another process"
                placeholder="Add another, e.g. Hire someone"
                value={draft}
                maxLength={80}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => draft.trim() && addOther()}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addOther();
                  }
                }}
              />
            </label>
          </div>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// 3B · Talk through one step: a chat with Claude on the left, what it has
// understood so far on the right.

// Reveals a reply word by word when it arrives during the visit, as if it
// were streaming. Replies already there when the screen opens show in full.
function useReveal(id: string | undefined, text: string) {
  const [known] = useState(() => id);
  const [state, setState] = useState<{ id?: string; words: number }>({
    words: 0,
  });
  const total = text.split(/(\s+)/).length;
  const fresh = !!id && id !== known;
  const words = state.id === id ? state.words : 0;
  const done = !fresh || words >= total;
  useEffect(() => {
    if (done) return;
    const timer = setTimeout(
      () => setState({ id, words: words + 2 }),
      35 + Math.random() * 40,
    );
    return () => clearTimeout(timer);
  }, [done, id, words]);
  return {
    text: done ? text : text.split(/(\s+)/).slice(0, words).join(""),
    streaming: !done,
  };
}

// One square per big step, in the step's colour: filled with a tick when
// clear or skipped, filling up while started, dashed when parked for later.
// The current step is ringed. Each square opens its step.
const squareWords: Record<SquareState, string> = {
  clear: "clear",
  started: "started",
  todo: "not started",
  later: "for later",
  skipped: "skipped",
};
function StepSquares({
  flow,
  insights,
  current,
  goTo,
}: {
  flow: FlowStep[];
  insights: Insights;
  current: string;
  goTo: (step: string) => void;
}) {
  return (
    <ol className="onb-squares" aria-label="Big steps">
      {flow.map((s, i) => {
        const state = squareState(s, insights);
        const here = s.id === current;
        // The current square shows its number instead of how full it is.
        const fill =
          state === "started" && !here ? confidence(s, insights) / 4 : 0;
        return (
          <li key={s.id} style={tone(i)}>
            <button
              type="button"
              className="onb-square"
              data-state={state}
              aria-current={here ? "step" : undefined}
              aria-label={`Step ${i + 1}, ${s.title}: ${squareWords[state]}`}
              title={s.title}
              onClick={() => !here && goTo(detailStep(s.id))}
            >
              {fill > 0 && (
                <span
                  className="onb-square-fill"
                  style={{ height: `${fill * 100}%` }}
                />
              )}
              {here ? (
                <span className="onb-square-n">{i + 1}</span>
              ) : (
                (state === "clear" || state === "skipped") && (
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                )
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function DetailScreen({
  step: screen,
  answers,
  update,
  heading,
  profile,
  claudeCode,
  goTo,
}: ScreenProps) {
  const insights = insightsOf(profile);
  const { flow } = answers;
  const id = detailId(screen);
  const at = flow.findIndex((s) => s.id === id);
  const step = flow[at];
  // Claude Code's opening question, kept for the visit.
  const [opening] = useState(() =>
    step ? askAbout(flow, step.id, insights) : "",
  );
  // Set when Claude Code has taken a while to reply: it may not be running.
  const [slowAt, setSlowAt] = useState<number | null>(null);
  const waiting = !!step && awaitingInsight(step, insights);
  const revision = step?.revision ?? 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlowAt(revision), 25_000);
    return () => clearTimeout(timer);
  }, [waiting, revision]);
  const slow = waiting && slowAt === revision;

  // The conversation: Claude's opening question, then each message. A step
  // described before the chat existed starts with that description.
  const chat = step?.chat ?? [];
  const history: ChatMessage[] = [
    { id: "open", role: "assistant", text: opening },
    ...(!chat.length && step?.answer.trim()
      ? [{ id: "u0", role: "user" as const, text: step.answer.trim() }]
      : []),
    ...chat,
  ];
  const last = history.at(-1);
  const reveal = useReveal(
    last?.role === "assistant" && last.id !== "open" ? last.id : undefined,
    last?.text ?? "",
  );
  if (!step) return <Title heading={heading} title="This step was removed" />;
  const messages = reveal.streaming
    ? [...history.slice(0, -1), { ...last!, text: reveal.text }]
    : history;
  const insight = latestInsight(step, insights);
  const level = confidence(step, insights);
  const followUp = currentInsight(step, insights)?.followUp;
  const send = (text: string) => update({ flow: sendMessage(flow, step.id, text) });
  const found = [
    ...(insight?.found?.people ?? []).map((x) => `${x} · person`),
    ...(insight?.found?.records ?? []).map((x) => `${x} · record`),
    ...(insight?.found?.tools ?? []).map((x) => `${x} · tool`),
  ];
  return (
    <div className="onb-detail" style={tone(at)}>
      <div className="onb-detail-main">
        <div className="onb-where">
          <StepSquares
            flow={flow}
            insights={insights}
            current={step.id}
            goTo={goTo}
          />
          <strong className="onb-crumb">
            Step {at + 1} of {flow.length} · {step.title}
          </strong>
        </div>
        <h1 ref={heading} tabIndex={-1} className="sr-only">
          {step.title}
        </h1>
        <div className="onb-chat">
          <AIChat
            className="onb-chat-thread"
            actions={false}
            messages={messages}
            status={
              reveal.streaming
                ? "streaming"
                : waiting && claudeCode && !slow
                  ? "submitted"
                  : "ready"
            }
            onSend={send}
            placeholder="Describe it like you’re training someone new…"
            beforeComposer={
              followUp && !waiting && !reveal.streaming ? (
                <div className="onb-chat-chips" aria-label="Quick answers">
                  {followUp.options.map((o) => (
                    <button
                      key={o}
                      type="button"
                      className="onb-chip"
                      onClick={() => send(o)}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              ) : null
            }
          />
        </div>
        {waiting && slow && claudeCode && (
          <p className="onb-quiet">
            Claude Code isn’t replying. What you’ve said is saved and used
            when it builds your map.
          </p>
        )}
        {!claudeCode && (
          <p className="onb-quiet">
            Claude Code isn’t connected to this page, so replies won’t come.
            What you write is saved and used when it builds your map.
          </p>
        )}
      </div>
      <aside className="onb-detail-map" aria-label={`Inside ${step.title}`}>
        <div className="onb-detail-map-head">
          <strong>Inside “{step.title}”</strong>
          <span data-clear={level === 4 || undefined}>
            {waiting ? "Reading…" : confidenceLabels[level]}
          </span>
        </div>
        <Meter level={level} />
        {insight?.inside.length ? (
          <ol className="onb-inside" data-stale={waiting || undefined}>
            {insight.inside.map((x, k) => (
              <li key={`${k}-${x.title}`}>
                <strong>{x.title}</strong>
                {(x.who || x.tools?.length) && (
                  <small>
                    {[x.who, ...(x.tools ?? [])].filter(Boolean).join(" · ")}
                  </small>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="onb-inside-empty">
            {waiting
              ? "Claude is sketching what happens inside this step…"
              : "As you chat, Claude sketches what happens inside this step here."}
          </p>
        )}
        {insight?.summary && (
          <p className="onb-inside-summary">{insight.summary}</p>
        )}
        {found.length > 0 && (
          <div className="onb-found">
            <span>Found:</span>
            {found.map((f) => (
              <span key={f}>{f}</span>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}

/** The label for Continue on a step's screen: the next step to describe. */
export function detailContinue(
  answers: Answers,
  screen: string,
  insights = {},
) {
  const next = nextStepToDescribe(answers.flow, insights, detailId(screen));
  return next ? `Next: ${next.title}` : "All steps";
}
