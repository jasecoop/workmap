// The Add row at the bottom of each menu on the map, and the small form it
// opens (Paper ⑩, PbZ). Only the name is needed; the rest can be filled in
// from the new file's page any time.
import { useState } from "react";
import { ChevronLeft, Loader2, Plus } from "lucide-react";
import brain from "@/lib/brain";
import "./describe-step.css";
import { ADD_LABEL, asA, fileFor, needsArea, type AddFields, type AddKind } from "./add-to-workmap";

/** "+ ADD  Person  Area": the kinds this menu can hold. */
export function AddRow({ kinds, onAdd }: { kinds: AddKind[]; onAdd: (kind: AddKind) => void }) {
  return (
    <div className="add-row">
      <span className="add-row-label">
        <Plus aria-hidden="true" />
        Add
      </span>
      {kinds.map((k) => (
        <button key={k} type="button" className="add-row-button" onClick={() => onAdd(k)}>
          {ADD_LABEL[k]}
        </button>
      ))}
    </div>
  );
}

/** At the top of a search with no exact match: 'Add "Priya" as a person'. */
export function AddSuggestions({
  query,
  kinds,
  onAdd,
}: {
  query: string;
  kinds: AddKind[];
  onAdd: (kind: AddKind) => void;
}) {
  const name = query.trim();
  if (!name) return null;
  return (
    <>
      {kinds.map((k) => (
        <button key={k} type="button" className="card-menu-item add-suggestion" onClick={() => onAdd(k)}>
          <span className="card-menu-icon">
            <Plus aria-hidden="true" />
          </span>
          <span className="card-menu-label">
            Add “{name}” {asA(k)}
          </span>
        </button>
      ))}
    </>
  );
}

/** New person / area / tool…: name first, details later. */
export function AddForm({
  kind,
  initialName = "",
  initialArea = "",
  onBack,
  onSave,
}: {
  kind: AddKind;
  initialName?: string;
  initialArea?: string;
  onBack: () => void;
  onSave: (fields: AddFields) => Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [role, setRole] = useState("");
  const [area, setArea] = useState(initialArea);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const askArea = needsArea(kind) || kind === "agent";
  const submit = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave({ name: name.trim(), role, area });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };
  return (
    <form
      className="add-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          // Back to the list, not out of the menu.
          e.preventDefault();
          e.stopPropagation();
          onBack();
        }
      }}
    >
      <button type="button" className="add-form-back" onClick={onBack}>
        <ChevronLeft aria-hidden="true" />
        New {ADD_LABEL[kind].toLowerCase()}
      </button>
      <label>
        <span>Name</span>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {kind === "person" && (
        <label>
          <span>Role</span>
          <input
            placeholder="Optional, e.g. Pricing lead"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          />
        </label>
      )}
      {askArea && (
        <label>
          <span>Area</span>
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            {!needsArea(kind) && <option value="">Optional</option>}
            {brain.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {error && (
        <p className="add-form-error" role="alert">
          {error}
        </p>
      )}
      <div className="add-form-foot">
        <code>{kind === "state" ? "a status on this map" : fileFor(kind, name || "new")}</code>
        <button type="submit" disabled={!name.trim() || saving}>
          {saving && <Loader2 className="spin" aria-hidden="true" />}
          Add and pick
        </button>
      </div>
    </form>
  );
}
