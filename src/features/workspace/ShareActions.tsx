import { Cloud, Eye, Laptop } from "lucide-react";
import { viewOnly } from "@/lib/brain";
import { extensions, hooks } from "@workmap/extensions";
import { LocalShare } from "./LocalShare";

// Top right of a map: where this workspace lives (on this computer, or in
// Workmap Cloud) and the Share button. Any Workmap can be shared as a
// view-only link (ADR 0002); a local one is published from this computer.
export function ShareActions() {
  const CloudShare = extensions.share;
  // Someone opening a shared link can look, not change or share.
  if (viewOnly)
    return (
      <div className="share-actions">
        <span className="share-actions-place" data-place="link" title="Anyone with this link can see this Workmap">
          <Eye aria-hidden="true" />
          View only
        </span>
      </div>
    );
  const hosted = Boolean(hooks.hosted);
  return (
    <div className="share-actions">
      <span
        className="share-actions-place"
        data-place={hosted ? "cloud" : "local"}
        title={
          hosted
            ? "This workspace is in Workmap Cloud"
            : "This workspace is a folder on this computer"
        }
      >
        {hosted ? <Cloud aria-hidden="true" /> : <Laptop aria-hidden="true" />}
        {hosted ? "Cloud" : "Local"}
      </span>
      {/* A cloud workspace shares through Workmap Cloud's Share; a local
          one publishes a link from this computer (#49). */}
      {CloudShare && hosted ? <CloudShare /> : <LocalShare />}
    </div>
  );
}
