import { ReferenceText } from "../references/ReferenceText";
import { ChoiceSelect } from "@/components/choice-select";
import { CloudSlot } from "@/extensions/CloudSlot";
import { ReferenceInput } from "../references/ReferenceInput";
import { ProcessLifecycle } from "./ProcessLifecycle";
import { ViewSwitch } from "./ViewSwitch";
import { AutomationScore } from "./StepStatus";
import { processSteps } from "./automation.mjs";
import { companyName, companyId, scopedKey } from "../../lib/brain.ts";
import { useRef, useState } from "react";
import { mapParams } from "./process-navigation";
import { ArrowRight, UserRound, Workflow, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { EditorButton } from "../editor/DefinitionEditor";
import { ChooseEntity } from "./ProcessDetails";
import { DefinitionText, Source } from "../catalogue/DefinitionContent";
import brain from "../../lib/brain.ts";
import {
  processes,
  automationRoute,
  kindLabel,
  type Process,
  type Step,
  type SipocKind,
  type SipocCard,
} from "./process-data";
import { tools } from "../directory/directory-data";
import "../directory/directory.css";
import { AutomationDetail } from "./AutomationDetail";
import "../catalogue/catalogue.css";
import "./processes.css";
import "./process-details.css";
const outcome = (value: string) => value.replaceAll("-", " ");
export function ProcessWorkspace({
  id,
  view,
  automationId,
  create = false,
  processOverride,
}: {
  id: string;
  view?: string;
  automationId?: string;
  create?: boolean;
  processOverride?: Process;
}) {
  const process = processOverride ?? processes.find((p) => p.id === id);
  // A link can open a step's window straight away (?step=).
  const [selected, setSelected] = useState<string | null>(() => {
    const { step } = mapParams();
    const found = (
      processOverride ?? processes.find((p) => p.id === id)
    )?.steps.find((s) => s.id === step);
    return found ? found.id : null;
  });
  const [card, setCard] = useState<{ kind: SipocKind; card: SipocCard } | null>(
    null,
  );
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The subprocess the map is showing, so the header names it too.
  const [inner, setInner] = useState<{
    id: string;
    title: string;
    notes: string;
  } | null>(null);
  if (!process)
    return (
      <section className="process-page">
        <h1>Process not found</h1>
        <a href="#/processes">Workmaps</a>
      </section>
    );
  if (view === "automation")
    return <AutomationDetail process={process} stepId={automationId} />;
  const mainMap = create || process.process_role === "company-root";
  const step = process.steps.find((s) => s.id === selected);
  function openStep(stepId: string) {
    if (process!.steps.find((s) => s.id === stepId)?.automation)
      window.location.assign(automationRoute(id, stepId));
    else setSelected(stepId);
  }
  // Inside a sub-process of the main map, show the sub-process like any
  // other workflow: its own title, description and info strip.
  const atMain = mainMap && !inner;
  return (
    <section className="process-page process-workspace">
      <div className="process-heading">
        <div className="process-heading-text">
          <div className="process-title">
            {atMain && <Workflow size={24} />}
            {/* The main map is named after the business itself. */}
            <h1>
              {atMain ? (
                companyName
              ) : inner ? (
                inner.title
              ) : (
                <ReferenceText text={process.title} links={false} />
              )}
            </h1>
            {!atMain && (
              <span className="process-kind-tag">
                <Workflow aria-hidden="true" />
                {inner ? "Sub-process" : "Process"}
              </span>
            )}
          </div>
          {!inner && process.summary && (
            <p className="process-map-summary">
              <ReferenceText text={process.summary} links={false} />
            </p>
          )}
          {inner?.notes && <p className="process-map-summary">{inner.notes}</p>}
        </div>
      </div>
      {/* Every map gets the info strip, the main map too. A subprocess gets
          the same header as its process: its own area and
          owner when it names them, else the process's; the automation score
          counts its steps. */}
      {!create && <ProcessInfoStrip process={process} inside={inner?.id} />}
      <ProcessLifecycle
        process={process}
        onOpenStep={openStep}
        onFocusChange={setInner}
        create={create}
      />
      <Sheet
        open={!!step}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent className="definition-sheet" initialFocus={headingRef}>
          <SheetHeader>
            <p className="definition-eyebrow">
              {step &&
                (step.approval_required
                  ? "Human approval required"
                  : kindLabel(step.step_type))}
            </p>
            <SheetTitle ref={headingRef} tabIndex={-1}>
              <ReferenceText text={step?.title ?? ""} />
            </SheetTitle>
            <SheetDescription>
              <ReferenceText text={step?.summary ?? ""} />
            </SheetDescription>
          </SheetHeader>
          {step && (
            <div className="definition-details">
              <EditorButton
                kind="process-step"
                id={step.id}
                label="Edit instructions"
                small
              />
              <p className="process-owner mt-5">
                <UserRound size={13} />
                <ReferenceText text={step.responsible} />
              </p>
              <DefinitionText body={step.body} />
              <StepRequirements step={step} process={process} />
              <h3>Related instructions</h3>
              {process.transitions
                .filter((e) => e.from === step.id)
                .map((edge) => (
                  <button
                    className="step-next-button"
                    key={edge.outcome}
                    onClick={() => openStep(edge.to)}
                  >
                    <span>{outcome(edge.outcome)}</span>
                    {process.steps.find((s) => s.id === edge.to)?.title}
                    <ArrowRight size={14} />
                  </button>
                ))}
              <Source path={step.source} />
            </div>
          )}
        </SheetContent>
      </Sheet>
      {card && (
        <SipocEditor
          key={card.kind + card.card.id}
          process={process}
          kind={card.kind}
          card={card.card}
          onClose={() => setCard(null)}
        />
      )}
    </section>
  );
}
// Under a workflow's title on its map: who's responsible, what's waiting on a
// person, and its status. Department and owner change right here and save
// straight to the workflow's file.
function ProcessInfoStrip({
  process,
  inside,
}: {
  process: Process;
  inside?: string;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const container = inside
    ? process.lifecycle?.containers.find((c) => c.id === inside)
    : undefined;
  const waiting =
    (process.clarification?.trim() ? 1 : 0) +
    (process.open_questions ?? []).filter((q) => !q.answer.trim()).length;
  // Inside a sub-process, area and owner are saved on its container.
  function set(key: "group" | "owner", value: string | null) {
    if (!container || !process.lifecycle) return update({ [key]: value });
    return update({
      lifecycle: {
        ...process.lifecycle,
        containers: process.lifecycle.containers.map((c) => {
          const next = { ...c };
          delete next.issues;
          if (c.id === container.id) next[key] = value;
          return next;
        }),
      },
    });
  }
  async function update(fields: Record<string, unknown>) {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/brain/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: companyId,
          revision: brain.revision,
          mode: "edit",
          kind: "process",
          id: process.id,
          fields,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save.");
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }
  return (
    <div className="process-info-strip" aria-busy={saving}>
      <ViewSwitch processId={process.id} view="map" />
      <div className="process-info-field">
        <span>Area</span>
        <ChooseEntity
          kind="department"
          value={container?.group ?? process.group ?? null}
          placeholder="Choose area"
          onChange={(group) => void set("group", group)}
        />
      </div>
      <div className="process-info-field">
        <span>Owner</span>
        <ChooseEntity
          kind="person"
          value={container?.owner ?? process.owner ?? null}
          placeholder="Choose owner"
          onChange={(owner) => void set("owner", owner)}
        />
      </div>
      <AutomationScore
        steps={
          container ? container.transitions : processSteps(process.lifecycle)
        }
      />
      {waiting > 0 && (
        <a
          className="process-question-pill"
          href={`#/processes/${process.id}/edit`}
        >
          {waiting === 1 ? "1 open question" : `${waiting} open questions`}
        </a>
      )}
      {process.steps.some((step) => step.approval_required) && (
        <CloudSlot name="approvals" props={{ processId: process.id }} />
      )}
      {error && (
        <span className="process-info-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
function StepRequirements({ step, process }: { step: Step; process: Process }) {
  const action = brain.actions.find((a) => a.id === step.action);
  const stateChanges = (process.lifecycle?.containers ?? []).flatMap((c) =>
    c.transitions
      .filter((t) => t.step === step.id)
      .map((t) => ({ ...t, container: c.title })),
  );
  return (
    <div className="step-requirements">
      {stateChanges.length > 0 && (
        <div>
          <h3>Linked lifecycle transitions</h3>
          {stateChanges.map((t) => (
            <p key={`${t.container}/${t.id}`}>
              <a href={`#/processes/${process.id}/lifecycle`}>
                <ReferenceText text={t.title} links={false} />: {t.from} →{" "}
                {t.to}
              </a>
            </p>
          ))}
        </div>
      )}
      {step.approval_required && (
        <>
          <p className="process-approval-note">
            A person must review and approve this version before the approved
            route can continue. Changes return to preparation.
          </p>
          <CloudSlot
            name="approvals"
            props={{ processId: process.id, stepId: step.id }}
          />
        </>
      )}
      {!!step.tools?.length && (
        <div>
          <h3>Tools used at this step</h3>
          <div className="process-step-tools">
            {step.tools.map((id) => (
              <a key={id} href={`#/tools/${id}`}>
                {tools.find((t) => t.id === id)?.title ?? id}
                <ArrowRight size={12} />
              </a>
            ))}
          </div>
        </div>
      )}
      {step.inputs.length > 0 && (
        <div>
          <h3>Inputs</h3>
          <ul>
            {step.inputs.map((id) => (
              <li key={id}>
                {process.sipoc.inputs.find((c) => c.id === id)?.title}
              </li>
            ))}
          </ul>
        </div>
      )}
      {step.outputs.length > 0 && (
        <div>
          <h3>Produces</h3>
          <ul>
            {step.outputs.map((id) => (
              <li key={id}>
                {process.sipoc.outputs.find((c) => c.id === id)?.title}
              </li>
            ))}
          </ul>
        </div>
      )}
      {step.evidence.length > 0 && (
        <div>
          <h3>Completion evidence</h3>
          <ul>
            {step.evidence.map((item) => (
              <li key={item.id}>
                <ReferenceText text={item.title} links={false} />
                {item.required ? " · Required" : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      {action && (
        <div className="step-linked-action">
          <h3>
            <Zap size={13} />
            {action.name}
          </h3>
          <p>{action.description}</p>
          {action.preconditions.map((c) => (
            <p key={c.property}>
              Requires {c.property}: <strong>{String(c.equals)}</strong>
            </p>
          ))}
          {action.effects.map((c) => (
            <p key={c.property}>
              Sets {c.property}: <strong>{String(c.set)}</strong>
            </p>
          ))}
          <a href="#/business-map/actions">
            Action definitions <ArrowRight size={12} />
          </a>
        </div>
      )}
    </div>
  );
}
function SipocEditor({
  process,
  kind,
  card,
  onClose,
}: {
  process: Process;
  kind: SipocKind;
  card: SipocCard;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(card.title),
    [object, setObject] = useState(card.object ?? ""),
    [refs, setRefs] = useState(card.supplied_by ?? card.received_by ?? []),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const revision = useRef(brain.revision);
  const related =
    kind === "inputs"
      ? process.sipoc.suppliers
      : kind === "outputs"
        ? process.sipoc.customers
        : [];
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const sipoc = {
        ...process.sipoc,
        [kind]: process.sipoc[kind].map((c) =>
          c.id === card.id
            ? {
                ...c,
                title,
                object: object || null,
                ...(kind === "inputs"
                  ? { supplied_by: refs }
                  : kind === "outputs"
                    ? { received_by: refs }
                    : {}),
              }
            : c,
        ),
      };
      const response = await fetch("/api/brain/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: companyId,
          revision: revision.current,
          mode: "edit",
          kind: "process",
          id: process.id,
          fields: { sipoc },
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      sessionStorage.setItem(scopedKey("workmap.saved"), "Saved");
      window.location.reload();
    } catch (e) {
      setError(String(e));
      setSaving(false);
    }
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <SheetContent className="definition-editor">
        <SheetHeader>
          <SheetTitle>
            Edit {kind === "customers" ? "recipient" : kind.slice(0, -1)}
          </SheetTitle>
          <SheetDescription>
            Update the supporting input/output notes for this process.
          </SheetDescription>
        </SheetHeader>
        <form className="editor-form" onSubmit={save}>
          <div className="editor-fields">
            <label className="editor-field">
              <span>Description</span>
              <ReferenceInput
                label="Description"
                source={process.source}
                multiline
                required
                value={title}
                onChange={setTitle}
              />
            </label>
            <label className="editor-field">
              <span>Linked business object</span>
              <ChoiceSelect
                label="Linked business object"
                value={object}
                onChange={setObject}
                options={[
                  { value: "", label: "No business object link" },
                  ...brain.objects.map((o) => ({ value: o.id, label: o.name })),
                ]}
              />
            </label>
            {related.length > 0 && (
              <fieldset className="editor-row">
                <legend>
                  {kind === "inputs" ? "Supplied by" : "Received by"}
                </legend>
                {related.map((c) => (
                  <label className="editor-check" key={c.id}>
                    <input
                      type="checkbox"
                      checked={refs.includes(c.id)}
                      onChange={(e) =>
                        setRefs(
                          e.target.checked
                            ? [...refs, c.id]
                            : refs.filter((id) => id !== c.id),
                        )
                      }
                    />
                    {c.title}
                  </label>
                ))}
              </fieldset>
            )}
            <p className="editor-info">
              ID: {card.id}. Step references keep using this ID.
            </p>
            {error && (
              <p className="editor-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <footer className="editor-footer">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </footer>
        </form>
      </SheetContent>
    </Sheet>
  );
}
