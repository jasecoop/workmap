import React from "react";
import ReactDOM from "react-dom/client";
import { companyId, loadCompany, viewOnly } from "./lib/brain";
import { BootMark } from "./features/magic/BootMark";
import { hooks } from "@workmap/extensions";
import "./index.css";
async function start() {
  const root = ReactDOM.createRoot(document.getElementById("root")!);
  root.render(
    <BootMark
      label="Opening Workmap"
      detail="Reading your workspace’s files."
    />,
  );
  try {
    await loadCompany();
    // A view-only link has no folder or workspace to follow.
    if (viewOnly) {
      /* nothing to watch */
    } else if (hooks.watch) hooks.watch();
    else {
      if (!import.meta.env.DEV) watchFolder();
      noteMoved();
    }
    const { App } = await import("./App");
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );
  } catch (error) {
    root.render(
      <main style={{ padding: 40, fontFamily: "sans-serif", maxWidth: 700 }}>
        <h1>Could not open this workspace</h1>
        <p role="alert">
          {error instanceof Error ? error.message : String(error)}
        </p>
        <p>Your files have not been changed.</p>
        <a href="?company=footwear-example#/business-map/map">
          Open the footwear example
        </a>
      </main>,
    );
  }
}
// `npx workmap <folder>` reports file changes: reload to show them, or say
// what's wrong while the folder doesn't compile. Vite does this in development.
function watchFolder() {
  if (typeof EventSource === "undefined") return;
  const events = new EventSource("/api/events");
  // Onboarding follows its own progress and doesn't need a reload; Claude
  // Code writes many files while building, which would flash the page.
  events.addEventListener("reload", () => {
    if (!window.location.hash.startsWith("#/onboarding"))
      window.location.reload();
  });
  events.addEventListener("problem", (event) => {
    const { message } = JSON.parse((event as MessageEvent).data);
    let banner = document.getElementById("workmap-problem");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "workmap-problem";
      banner.setAttribute("role", "alert");
      banner.className = "workmap-problem";
      document.body.append(banner);
    }
    banner.textContent = `A file in this folder doesn't compile, so the map shows the last valid version. ${message}`;
  });
}
// A folder moved to Workmap Cloud (#45) is an archived copy: say so on
// every page, with the way to the cloud workspace.
function noteMoved() {
  fetch(`/api/share?company=${encodeURIComponent(companyId)}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((status: { moved?: { url: string } | null } | null) => {
      const url = status?.moved?.url;
      if (!url || !/^https?:\/\//.test(url)) return;
      const banner = document.createElement("div");
      banner.className = "ls-moved";
      banner.setAttribute("role", "status");
      const text = document.createElement("span");
      text.textContent = "This workspace moved to Workmap Cloud. This folder is an archived copy.";
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = "Open it in the cloud";
      banner.append(text, link);
      document.body.append(banner);
    })
    .catch(() => {});
}
void start();
