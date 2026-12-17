import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Copy, Globe, Link2, Share } from "lucide-react";
import { companyId } from "@/lib/brain";
import { cloudUrl } from "@/extensions/CloudSlot";
import type { ShareConnect, ShareLink, ShareStatus } from "../../../scripts/cloud-share.mjs";
import "./local-share.css";

// Share from the local app (#49, ADR 0002): publish one Workmap to a public
// link on Workmap Cloud. A warning comes first, saying exactly what will be
// public. It needs a free Workmap account; the files stay on this computer,
// and the link shows the copy sent until "Update link".

const subscribe = (on: () => void) => {
  window.addEventListener("hashchange", on);
  return () => window.removeEventListener("hashchange", on);
};
const currentWorkmap = () => window.location.hash.match(/^#\/processes\/([^/?]+)/)?.[1] ?? null;
const query = (workmap: string) =>
  `?company=${encodeURIComponent(companyId)}&workmap=${encodeURIComponent(workmap)}`;

async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/share${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Something went wrong.");
  return data as T;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function LocalShare() {
  const workmap = useSyncExternalStore(subscribe, currentWorkmap);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<ShareStatus | null>(null);
  const [connecting, setConnecting] = useState<ShareConnect | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = (id: string) =>
    call<ShareStatus>(query(id))
      .then(setStatus)
      .catch((e: Error) => setError(e.message));

  useEffect(() => {
    if (!open || !workmap) return;
    let live = true;
    call<ShareStatus>(query(workmap))
      .then((s) => live && setStatus(s))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [open, workmap]);

  // While the person approves the sign-in in their browser, ask now and then.
  useEffect(() => {
    if (!connecting || !workmap) return;
    const timer = window.setInterval(() => {
      call<{ pending?: boolean; signedIn?: boolean }>("/connect/poll", { attempt: connecting.attempt })
        .then((r) => {
          if (r.pending) return;
          setConnecting(null);
          void load(workmap);
        })
        .catch((e: Error) => {
          setConnecting(null);
          setError(e.message);
        });
    }, Math.max(connecting.interval, 2) * 1000);
    return () => window.clearInterval(timer);
  }, [connecting, workmap]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (!workmap || workmap === "new") return null;
  const run = <T,>(work: () => Promise<T>) => {
    setBusy(true);
    setError("");
    return work()
      .catch((e: Error) => {
        setError(e.message);
        return null;
      })
      .finally(() => setBusy(false));
  };
  const copy = (url: string) =>
    void navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  const host = status?.cloud ? new URL(status.cloud).host : "";
  const link = status?.link;

  return (
    <div className="ls-share" ref={box}>
      <button
        type="button"
        className="share-actions-button"
        aria-expanded={open}
        onClick={() => {
          setError("");
          setOpen((v) => !v);
        }}
      >
        <Share aria-hidden="true" />
        Share
      </button>
      {open && (
        <div className="ls-panel" role="dialog" aria-label="Share this Workmap">
          <h2>Share this Workmap</h2>
          {!status ? (
            <p>Loading…</p>
          ) : !status.cloud ? (
            <p>
              Sharing a link needs Workmap Cloud, which isn't available in this version yet.{" "}
              <a href={cloudUrl} target="_blank" rel="noreferrer">
                Read about Workmap Cloud
              </a>
            </p>
          ) : link ? (
            <>
              <p>Anyone with this link can see this Workmap as it was when you last published it.</p>
              <div className="ls-link">
                <Link2 aria-hidden="true" />
                <input readOnly value={link.url} aria-label="Link" onFocus={(e) => e.target.select()} />
                <button type="button" className="pd-button wh-small" onClick={() => copy(link.url)}>
                  {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="ls-note">
                Published {new Date(link.published).toLocaleString()}. Changes you make here don't show until you
                update the link.
              </p>
              <div className="ls-row">
                <button
                  type="button"
                  className="pd-button wh-small"
                  disabled={busy}
                  onClick={() =>
                    run(() => call<ShareLink>("/publish", { company: companyId, workmap })).then(
                      (next) => next && setStatus({ ...status, link: next }),
                    )
                  }
                >
                  Update link
                </button>
                <button
                  type="button"
                  className="pd-button wh-small"
                  disabled={busy}
                  onClick={() =>
                    run(() => call("/off", { company: companyId, workmap })).then(
                      (done) => done && setStatus({ ...status, link: null }),
                    )
                  }
                >
                  Turn off link
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="ls-warning" role="note">
                <Globe aria-hidden="true" />
                <p>
                  <strong>This Workmap will be published.</strong> Anyone with the link can see it at{" "}
                  <code>{host}/m/…</code>
                </p>
              </div>
              <p>
                The link shows {status.title ? <strong>{status.title}</strong> : "this Workmap"}
                {status.workmaps && status.workmaps > 1 ? ` and ${plural(status.workmaps - 1, "Workmap", "Workmaps")} inside it` : ""}
                {status.records ? `, with the ${plural(status.records, "thing", "things")} it uses` : ""}. Nothing else
                from this folder. People with the link can't change anything.
              </p>
              {status.signedIn ? (
                <button
                  type="button"
                  className="pd-button pd-button-primary"
                  disabled={busy}
                  onClick={() =>
                    run(() => call<ShareLink>("/publish", { company: companyId, workmap })).then((made) => {
                      if (!made) return;
                      setStatus({ ...status, link: made });
                      copy(made.url);
                    })
                  }
                >
                  Publish link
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
                  <p className="ls-note">Sharing needs a free Workmap account.</p>
                  <button
                    type="button"
                    className="pd-button pd-button-primary"
                    disabled={busy}
                    onClick={() =>
                      run(() => call<ShareConnect>("/connect", {})).then((started) => {
                        if (!started) return;
                        setConnecting(started);
                        window.open(started.verifyUrl, "_blank", "noopener");
                      })
                    }
                  >
                    Sign in to share
                  </button>
                </>
              )}
            </>
          )}
          {status?.signedIn && (
            <p className="ls-account">
              Signed in as {status.email}.{" "}
              <button
                type="button"
                className="ls-text-button"
                onClick={() => run(() => call("/signout", {})).then(() => {
                  if (workmap) void load(workmap);
                })}
              >
                Sign out
              </button>
            </p>
          )}
          {error && (
            <p className="ls-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
