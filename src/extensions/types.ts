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
};

export type SlotName = keyof WorkmapExtensions;
