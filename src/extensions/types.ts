import type { ComponentType } from "react";

// Paid features plug into the core through named slots. The core never imports
// them: a build points `@workmap/extensions` at a module that exports
// `extensions`, and the free build uses `none.ts`. A slot with no component
// shows a small "Available in Workmap Cloud" link instead.
export type WorkmapExtensions = {
  /** The Share button in the top bar. */
  share?: ComponentType;
  /** The Activity page: what ran, alerts and run history. */
  activity?: ComponentType;
  /** Approvals across a team: on a process with steps that need approval,
   * and on each of those steps. */
  approvals?: ComponentType<{ processId: string; stepId?: string }>;
  /** A cloud workspace's members and their access, on the workspace home
   * (ADR 0002). Only a hosted workspace shows it. */
  members?: ComponentType;
  /** How a cloud workspace's members connect their AI tools (its MCP
   * address), on the workspace home. Only a hosted workspace shows it. */
  connectAi?: ComponentType;
};

export type SlotName = keyof WorkmapExtensions;

/** Behaviour a build can change outside the slots. */
export type WorkmapHooks = {
  /** True when the app is served by Workmap Cloud: the workspace lives
   * there, not in a folder on this computer. */
  hosted?: boolean;
  /** Keep the open page up to date. The local build watches the folder
   * (`/api/events`); a hosted workspace listens for its own changes. */
  watch?: () => void;
};
