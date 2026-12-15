// The states another object can be in, for a step that makes or changes it:
// the states drawn on any Workmap that follows that object, else the
// options of its status property.
import brain from "@/lib/brain";

export function objectStates(objectId: string): { value: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const p of brain.processes)
    for (const c of p.lifecycle?.containers ?? [])
      if (c.object === objectId)
        for (const s of c.states) if (!seen.has(s.value)) seen.set(s.value, s.label);
  if (seen.size) return [...seen].map(([value, label]) => ({ value, label }));
  const object = brain.objects.find((o) => o.id === objectId);
  const status =
    object?.properties.find((p) => p.type === "enum" && /status|stage|state/i.test(p.id)) ??
    object?.properties.find((p) => p.type === "enum");
  return (status?.options ?? []).map((value) => ({ value, label: value }));
}

/** A state's label, or the value as written. */
export const stateLabel = (objectId: string, value?: string | null) =>
  value ? (objectStates(objectId).find((s) => s.value === value)?.label ?? value) : undefined;
