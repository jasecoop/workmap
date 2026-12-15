// Shared pieces of a map card (Paper: "Workmap · node codes & on-card
// editing", ⑧ Final set): the code tag with the kind's icon inside it, a row
// (icon, small caps label, value), an object chip in its area's colour, and
// a row that leads somewhere, with its own port on the card's edge.
import { Handle, Position } from "@xyflow/react";
import {
  ArrowRight,
  Bot,
  Box,
  Check,
  ChevronDown,
  Circle,
  Clock,
  Diamond,
  Flag,
  GitMerge,
  Map as MapIcon,
  MessageSquare,
  Play,
  Plug,
  ShieldCheck,
  Square,
  User,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import brain from "@/lib/brain";
import type { StartEvent } from "./lifecycle-types";

export type NodeIconKind =
  | "action"
  | "human"
  | "ai"
  | "review"
  | "state"
  | "start-state"
  | "end"
  | "stopped"
  | "meet"
  | "decision"
  | StartEvent["kind"];

const ICONS: Record<NodeIconKind, LucideIcon> = {
  action: ArrowRight,
  human: User,
  ai: Bot,
  review: ShieldCheck,
  state: Circle,
  "start-state": Flag,
  end: Check,
  stopped: Square,
  meet: GitMerge,
  decision: Diamond,
  manual: MessageSquare,
  schedule: Clock,
  "object-change": Box,
  process: MapIcon,
  external: Plug,
  parent: Play,
};

/** A4, S2, D1, T1: dark tag with the kind's icon inside. */
export function CodeTag({ code, kind }: { code?: string; kind: NodeIconKind }) {
  const Icon = ICONS[kind];
  return (
    <span className="node-code" data-kind={kind}>
      <Icon aria-hidden="true" />
      {code && <span>{code}</span>}
    </span>
  );
}

/** The colour of the area an object belongs to. */
export function objectColor(objectId?: string | null) {
  const object = brain.objects.find((o) => o.id === objectId);
  return brain.groups.find((g) => g.id === object?.group)?.color ?? "#7a848d";
}

/** An object as a chip in its area's colour, with an optional state. */
export function ObjectChip({
  id,
  name,
  state,
  moved,
  menu,
}: {
  id?: string | null;
  name: string;
  /** The object's state, as a pill inside the chip (Paper: "Workmap ·
   * action window review", ⑤): a ring on In, solid on Out. */
  state?: string;
  moved?: boolean;
  /** Shows the caret that says the state can be changed. */
  menu?: boolean;
}) {
  return (
    <span
      className="node-object"
      data-state={state ? "true" : undefined}
      style={{ "--object-color": objectColor(id) } as CSSProperties}
    >
      <Box aria-hidden="true" />
      <strong>{name}</strong>
      {state && (
        <span className="node-object-state" data-moved={moved || undefined}>
          <i />
          {state}
          {menu && <ChevronDown aria-hidden="true" />}
        </span>
      )}
    </span>
  );
}

/** One row: icon, small caps label, value. */
export function NodeRow({
  icon: Icon,
  label,
  children,
  link,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
  /** A row that leads somewhere: tinted to the card's edge, with a port. */
  link?: string;
  tone?: "approved" | "changes" | "yes" | "no";
}) {
  return (
    <div className="node-row" data-link={link ? "true" : undefined} data-tone={tone}>
      <Icon className="node-row-icon" aria-hidden="true" />
      <span className="node-row-label">{label}</span>
      <span className="node-row-value">{children}</span>
      {link && (
        <Handle
          type="source"
          position={Position.Right}
          id={link}
          isConnectableEnd={false}
          className="node-row-port"
        />
      )}
    </div>
  );
}

/** Where a row leads: the target's code and name. */
export function LinkTarget({ code, name }: { code?: string; name?: string }) {
  if (!code && !name) return <span className="node-row-muted">Not connected</span>;
  return (
    <>
      {code && <code className="node-link-code">{code}</code>}
      {name && <span className="node-row-muted">{name}</span>}
    </>
  );
}
