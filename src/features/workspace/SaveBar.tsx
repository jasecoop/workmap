import { Save } from "lucide-react";
import "./save-bar.css";

/** The unmissable "you have unsaved changes" bar. Shown only while there is
 * something to save; the primary button is large on purpose. */
export function SaveBar({
  message,
  detail,
  saveLabel,
  saving,
  disabled,
  error,
  onSave,
  onDiscard,
  discardLabel = "Discard",
  placement = "page",
}: {
  message: string;
  detail?: string;
  saveLabel: string;
  saving: boolean;
  disabled?: boolean;
  error?: string;
  onSave: () => void;
  onDiscard?: () => void;
  discardLabel?: string;
  placement?: "page" | "canvas";
}) {
  return (
    <div
      className="save-bar"
      data-placement={placement}
      role="region"
      aria-label="Unsaved changes"
    >
      <span className="save-bar-dot" aria-hidden="true" />
      <div className="save-bar-text">
        <strong>{message}</strong>
        {error ? (
          <span role="alert" className="save-bar-error">
            {error}
          </span>
        ) : (
          detail && <span>{detail}</span>
        )}
      </div>
      {onDiscard && (
        <button
          type="button"
          className="save-bar-discard"
          disabled={saving}
          onClick={onDiscard}
        >
          {discardLabel}
        </button>
      )}
      <button
        type="button"
        className="save-bar-save"
        disabled={saving || disabled}
        onClick={onSave}
      >
        <Save aria-hidden="true" />
        {saving ? "Saving…" : saveLabel}
      </button>
    </div>
  );
}
