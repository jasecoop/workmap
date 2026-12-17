import { Cloud, Eye, Laptop, Share } from "lucide-react";
import { viewOnly } from "@/lib/brain";
import { extensions, hooks } from "@workmap/extensions";
import { cloudUrl } from "@/extensions/CloudSlot";

// Top right of a map: where this workspace lives (on this computer, or in
// Workmap Cloud) and the Share button. Sharing is a Cloud feature, so in the
// free build the button explains where to get it.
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
      {CloudShare ? (
        <CloudShare />
      ) : (
        <a
          className="share-actions-button"
          href={cloudUrl}
          target="_blank"
          rel="noreferrer"
          title="Share: available in Workmap Cloud"
        >
          <Share aria-hidden="true" />
          Share
        </a>
      )}
    </div>
  );
}
