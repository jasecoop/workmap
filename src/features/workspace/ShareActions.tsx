import { Cloud, Laptop, Share } from "lucide-react";
import { extensions } from "@workmap/extensions";
import { cloudUrl } from "@/extensions/CloudSlot";

// Top right of a map: where this workspace lives (on this computer, or in
// Workmap Cloud) and the Share button. Sharing is a Cloud feature, so in the
// free build the button explains where to get it.
export function ShareActions() {
  const CloudShare = extensions.share;
  return (
    <div className="share-actions">
      <span
        className="share-actions-place"
        data-place={CloudShare ? "cloud" : "local"}
        title={
          CloudShare
            ? "This workspace is in Workmap Cloud"
            : "This workspace is a folder on this computer"
        }
      >
        {CloudShare ? <Cloud aria-hidden="true" /> : <Laptop aria-hidden="true" />}
        {CloudShare ? "Cloud" : "Local"}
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
