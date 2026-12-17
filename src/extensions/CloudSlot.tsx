import type { ComponentProps, ComponentType, ReactNode } from "react";
import { Cloud } from "lucide-react";
import { extensions } from "@workmap/extensions";
import type { SlotName, WorkmapExtensions } from "./types";
import "./cloud-slot.css";

// Where people read about Workmap Cloud. One place, so it changes once when
// the domain is decided.
export const cloudUrl = "https://github.com/jasecoop/workmap#workmap-cloud";

const labels: Record<SlotName, string> = {
  share: "Share",
  activity: "Activity",
  approvals: "Team approvals",
  moveToCloud: "Move to cloud",
  members: "Members & access",
};

// What a full-page slot would show, in one line.
const descriptions: Record<SlotName, string> = {
  share: "Send a link to your map, so your team or a client can read it.",
  activity:
    "See what ran: each step's last run, who or which agent ran it, and what failed.",
  approvals: "Approve or reject the steps that are waiting for someone.",
  moveToCloud:
    "Move this workspace to the cloud to work on its Workmaps with other people.",
  members: "Invite people and choose who can read or edit.",
};

type SlotProps<N extends SlotName> = ComponentProps<
  NonNullable<WorkmapExtensions[N]>
>;

// Renders the paid feature when the build has it, or a small link to Workmap
// Cloud in its place (or `fallback`, when the place needs its own look).
export function CloudSlot<N extends SlotName>({
  name,
  variant = "inline",
  props,
  fallback,
}: {
  name: N;
  variant?: "inline" | "page";
  props?: SlotProps<N>;
  fallback?: ReactNode;
}) {
  // Each slot's props are checked at the call site through `props`.
  const Feature = extensions[name] as
    ComponentType<Record<string, unknown>> | undefined;
  if (Feature) return <Feature {...props} />;
  if (fallback !== undefined) return <>{fallback}</>;
  const link = (
    <a
      className="cloud-slot"
      data-variant={variant}
      data-slot-name={name}
      title={`${labels[name]}: available in Workmap Cloud`}
      href={cloudUrl}
      target="_blank"
      rel="noreferrer"
    >
      <Cloud aria-hidden="true" />
      <span>
        {variant === "inline" && <strong>{labels[name]}</strong>}
        <span className="cloud-slot-note">Available in Workmap Cloud</span>
      </span>
    </a>
  );
  if (variant === "inline") return link;
  return (
    <section className="cloud-slot-page" aria-labelledby={`cloud-${name}`}>
      <h1 id={`cloud-${name}`}>{labels[name]}</h1>
      <p>{descriptions[name]}</p>
      {link}
    </section>
  );
}
