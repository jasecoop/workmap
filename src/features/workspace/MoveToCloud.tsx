import { useCallback, useEffect, useState } from "react";
import { Cloud } from "lucide-react";
import { companyId } from "@/lib/brain";
import { cloudUrl } from "@/extensions/CloudSlot";
import type { ShareMoved, ShareStatus } from "../../../scripts/cloud-share.mjs";
import { shareCall, useCloudSignIn } from "./cloud-account";
import "./local-share.css";

// Move this workspace to Workmap Cloud (#45, ADR 0002) so others can work
// on it. One way: the files are uploaded once and the cloud copy becomes the
// only one. This folder stays on the computer, marked as moved.

export function MoveToCloud() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<ShareStatus | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [moved, setMoved] = useState<ShareMoved | null>(null);
  const load = useCallback(() => {
    shareCall<ShareStatus>(`?company=${encodeURIComponent(companyId)}`)
      .then(setStatus)
      .catch((e: Error) => setError(e.message));
  }, []);
  const { connecting, start } = useCloudSignIn(load, setError);
  useEffect(() => {
    if (open) load();
  }, [open, load]);
  const run = (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    work()
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };
  const done = moved ?? status?.moved ?? null;

  return (
    <>
      <button type="button" className="pd-button pd-button-primary wh-small" onClick={() => setOpen(true)}>
        <Cloud aria-hidden="true" /> Move to cloud
      </button>
      {open && (
        <div className="ls-overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && !busy && setOpen(false)}>
          <div className="ls-panel ls-dialog" role="dialog" aria-modal="true" aria-label="Move this workspace to the cloud">
            <h2>Move this workspace to the cloud</h2>
            {!status ? (
              <p>Loading…</p>
            ) : !status.cloud ? (
              <p>
                Workmap Cloud isn't available in this version yet.{" "}
                <a href={cloudUrl} target="_blank" rel="noreferrer">
                  Read about Workmap Cloud
                </a>
              </p>
            ) : done ? (
              <>
                <p>
                  <strong>This workspace now lives in Workmap Cloud.</strong> This folder is kept as an archived copy;
                  Workmap no longer uses it.
                </p>
                {done.skipped?.length ? (
                  <p className="ls-note">
                    {done.skipped.length} file{done.skipped.length === 1 ? " wasn't" : "s weren't"} moved because{" "}
                    {done.skipped.length === 1 ? "it isn't" : "they aren't"} text: {done.skipped.slice(0, 3).join(", ")}
                    {done.skipped.length > 3 ? "…" : ""}
                  </p>
                ) : null}
                <a className="pd-button pd-button-primary" href={done.url} target="_blank" rel="noreferrer">
                  Open it in Workmap Cloud
                </a>
              </>
            ) : (
              <>
                <div className="ls-warning" role="note">
                  <Cloud aria-hidden="true" />
                  <p>
                    <strong>This is one way.</strong> Workmap uploads this folder's files, and the cloud copy becomes
                    the only one.
                  </p>
                </div>
                <ul className="ls-list">
                  <li>You invite people and choose who can read or edit.</li>
                  <li>This folder stays on your computer, but Workmap stops using it. Changes made here won't reach the cloud.</li>
                  <li>AI tools working in this folder should use the cloud workspace instead.</li>
                  <li>You can download the files again at any time.</li>
                </ul>
                {status.signedIn ? (
                  <button
                    type="button"
                    className="pd-button pd-button-primary"
                    disabled={busy}
                    onClick={() =>
                      run(() => shareCall<ShareMoved>("/move", { company: companyId }).then(setMoved))
                    }
                  >
                    {busy ? "Moving…" : "Move to cloud"}
                  </button>
                ) : connecting ? (
                  <div className="ls-connect">
                    <p>Approve the sign-in in your browser. Check it shows this code:</p>
                    <p className="ls-code">{connecting.userCode}</p>
                    <a className="pd-button wh-small" href={connecting.verifyUrl} target="_blank" rel="noreferrer">
                      Open the sign-in page again
                    </a>
                  </div>
                ) : (
                  <>
                    <p className="ls-note">Moving needs a Workmap account.</p>
                    <button type="button" className="pd-button pd-button-primary" disabled={busy} onClick={() => run(start)}>
                      Sign in to move
                    </button>
                  </>
                )}
                <button type="button" className="ls-text-button" disabled={busy} onClick={() => setOpen(false)}>
                  Not now
                </button>
              </>
            )}
            {error && (
              <p className="ls-error" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
