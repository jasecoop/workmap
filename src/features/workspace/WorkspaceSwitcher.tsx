import { useEffect, useRef, useState } from "react";
import { Building2, Check, Cloud, ExternalLink, Laptop, Plus } from "lucide-react";
import { hooks } from "@workmap/extensions";
import { companies, companyId, companyName, switchCompany } from "@/lib/brain";
import type { CloudWorkspaceList } from "../../../scripts/cloud-share.mjs";
import "./workspace-switcher.css";

// The workspace switcher, on the logo (#44, ADR 0002). It lists the
// workspaces on this computer and the person's workspaces in Workmap Cloud,
// each marked Local or Cloud, and how to make a new one. The local app
// shows cloud workspaces once the person has signed in to Workmap Cloud
// (to share or move); they open in the browser.

type Entry = { id: string; name: string; place: "local" | "cloud"; url?: string };

export function WorkspaceSwitcher() {
  const hosted = Boolean(hooks.hosted);
  const [open, setOpen] = useState(false);
  const [cloud, setCloud] = useState<CloudWorkspaceList | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || hosted) return;
    let live = true;
    fetch("/api/share/workspaces", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((list: CloudWorkspaceList | null) => live && setCloud(list))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, hosted]);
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

  const local: Entry[] = hosted ? [] : companies.map((c) => ({ ...c, place: "local" }));
  const inCloud: Entry[] = hosted
    ? companies.map((c) => ({ ...c, place: "cloud" }))
    : (cloud?.workspaces ?? []).map((w) => ({ id: w.id, name: w.name, place: "cloud", url: w.url }));
  const item = (w: Entry) => {
    const current = w.place === (hosted ? "cloud" : "local") && w.id === companyId;
    const Icon = w.place === "cloud" ? Cloud : Laptop;
    const label = (
      <>
        <Icon aria-hidden="true" className="wsw-place" />
        <span className="wsw-name">{w.name}</span>
        {current ? <Check aria-hidden="true" /> : w.url ? <ExternalLink aria-hidden="true" /> : null}
      </>
    );
    return w.url ? (
      <a key={`${w.place}:${w.id}`} role="menuitem" className="wsw-item" href={w.url} target="_blank" rel="noreferrer">
        {label}
      </a>
    ) : (
      <button
        key={`${w.place}:${w.id}`}
        type="button"
        role="menuitemradio"
        aria-checked={current}
        className="wsw-item"
        onClick={() => {
          setOpen(false);
          switchCompany(w.id);
        }}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="wsw" ref={box}>
      <button
        type="button"
        className="workmap-rail-company"
        title={`${companyName}: switch workspace`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Building2 aria-hidden="true" />
        <span className="sr-only">Workspace: {companyName}. Switch workspace</span>
      </button>
      {open && (
        <div className="wsw-menu" role="menu" aria-label="Workspaces">
          {local.length > 0 && (
            <>
              <p className="wsw-heading">On this computer</p>
              {local.map(item)}
            </>
          )}
          {inCloud.length > 0 && (
            <>
              <p className="wsw-heading">In Workmap Cloud</p>
              {inCloud.map(item)}
            </>
          )}
          <div className="wsw-foot">
            {hosted ? (
              <a role="menuitem" className="wsw-item" href="/workspaces">
                <Plus aria-hidden="true" className="wsw-place" />
                <span className="wsw-name">New workspace</span>
              </a>
            ) : (
              <>
                <p className="wsw-hint">
                  New workspace on this computer: <code>npx workmap init &lt;folder&gt;</code>
                </p>
                {cloud?.cloud && (
                  <a role="menuitem" className="wsw-item" href={`${cloud.cloud}/workspaces`} target="_blank" rel="noreferrer">
                    <Plus aria-hidden="true" className="wsw-place" />
                    <span className="wsw-name">New workspace in Workmap Cloud</span>
                    <ExternalLink aria-hidden="true" />
                  </a>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
