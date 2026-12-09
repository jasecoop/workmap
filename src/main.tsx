import React from "react";
import ReactDOM from "react-dom/client";
import { loadCompany } from "./lib/brain";
import { Loader } from "./components/ui/loader";
import "./index.css";
async function start() {
  const root = ReactDOM.createRoot(document.getElementById("root")!);
  root.render(
    <Loader
      screen
      label="Opening Workmap"
      detail="Reading your company’s files."
    />,
  );
  try {
    await loadCompany();
    if (!import.meta.env.DEV) watchFolder();
    const { App } = await import("./App");
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );
  } catch (error) {
    root.render(
      <main style={{ padding: 40, fontFamily: "sans-serif", maxWidth: 700 }}>
        <h1>Could not load this company</h1>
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
  events.addEventListener("reload", () => window.location.reload());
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
void start();
