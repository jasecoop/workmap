import { ReferenceText } from "../references/ReferenceText";
import { ChoiceSelect } from "@/components/choice-select";
import { CloudSlot } from "@/extensions/CloudSlot";
import { ReferenceInput } from "../references/ReferenceInput";
import { ProcessLifecycle } from "./ProcessLifecycle";
import { ViewSwitch } from "./ViewSwitch";
import { AutomationScore } from "./StepStatus";
import { processSteps } from "./automation.mjs";
import { companyId, scopedKey } from "../../lib/brain.ts";
import { useEffect, useRef, useState } from "react";
import { mapParams } from "./process-navigation";
import { ArrowRight, UserRound, Zap } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ShareActions } from "../workspace/ShareActions";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { EditorButton } from "../editor/DefinitionEditor";
import { ChooseEntity, ProcessDetails } from "./ProcessDetails";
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
import "./map-chrome.css";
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
  const details = view === "edit";
  // The sheet stays a moment after Details closes, to slide down.
  const [wasDetails, setWasDetails] = useState(details);
  const [closing, setClosing] = useState(false);
  if (details !== wasDetails) {
    setWasDetails(details);
    setClosing(!details);
  }
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => setClosing(false), 320);
    return () => window.clearTimeout(timer);
  }, [closing]);
  const sheet = details ? "open" : closing ? "closing" : null;
  if (!process)
    return (
      <section className="process-page">
        <h1>Process not found</h1>
        <a href="#/processes">Workmaps</a>
      </section>
    );
  if (view === "automation")
    return <AutomationDetail process={process} stepId={automationId} />;
  const step = process.steps.find((s) => s.id === selected);
  function openStep(stepId: string) {
    if (process!.steps.find((s) => s.id === stepId)?.automation)
      window.location.assign(automationRoute(id, stepId));
    else setSelected(stepId);
  }
  function backToMap() {
    const query = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    query.delete("step");
    const next = query.toString();
    window.location.hash = `/processes/${process!.id}${next ? `?${next}` : ""}`;
  }
  return (
    <section
      className="process-page process-workspace"
      data-details={details ? "true" : undefined}
    >
      {/* The map fills the page. Its path, the Map/Details switch, Display
          and Share float on it; area, owner and automation sit in the
          bottom-right corner. */}
      <ProcessLifecycle
        process={process}
        onOpenStep={openStep}
        onFocusChange={setInner}
        create={create}
        peek={details ? 150 : 0}
        chrome={{
          leading: <SidebarTrigger className="process-map-panel-toggle" />,
          center: create ? undefined : (
            <ViewSwitch
              processId={process.id}
              view={details ? "details" : "map"}
            />
          ),
          actions: <ShareActions />,
          corner: create ? undefined : (
            <ProcessInfoStrip process={process} inside={inner?.id} />
          ),
        }}
      />
      {/* Details slide up over the map, leaving its top in view. A click on
          that strip of map slides them back down. */}
      {sheet && (
        <>
          {details && (
            <button
              type="button"
              className="process-details-backdrop"
              aria-label="Back to map"
              onClick={backToMap}
            />
          )}
          <div
            className="process-details-sheet"
            data-state={sheet}
            role="dialog"
            aria-label="Details"
          >
            <span className="process-details-grip" aria-hidden="true" />
            <ProcessDetails id={process.id} embedded />
          </div>
        </>
      )}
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
  // Two small panels in the map's bottom-right corner: who's responsible,
  // then how automated it is.
  return (
    <>
      <div className="process-map-facts" aria-busy={saving}>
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
      <div className="process-map-automation">
        <AutomationScore
          steps={
            container ? container.transitions : processSteps(process.lifecycle)
          }
        />
      </div>
    </>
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
