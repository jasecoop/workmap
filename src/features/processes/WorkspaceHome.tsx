import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  Cloud,
  Folder,
  FolderPlus,
  Laptop,
  Lock,
  Plus,
  Workflow,
} from "lucide-react";
import brain, { companyId, companyName } from "@/lib/brain";
import { referenceText } from "@/lib/entity-references.mjs";
import { CloudSlot, cloudUrl } from "@/extensions/CloudSlot";
import { exampleMap } from "./example-map";
import { mapNode, workMapTree } from "./work-map-tree.mjs";
import {
  previewNodes,
  totalSteps,
  updatedLabel,
} from "./map-preview.mjs";
import type {
  LinkResult,
  WorkspaceInfo,
} from "../../../scripts/workspace-home.mjs";
import "./process-details.css";
import "./workspace-home.css";
import { greeting } from "../magic/MagicLayer";
import { processFreshClass } from "../magic/freshness";
import { firstView } from "../magic/motion";
import { Tick } from "../magic/Tick";

const api = (path: string) =>
  `/api/workspace${path}?company=${encodeURIComponent(companyId)}`;

async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(api(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Something went wrong.");
  return data as T;
}

// The workspace home (Paper board ②g): every Workmap in the folder as a card
// with a picture of its map, and how to use the folder with your AI. A local
// workspace has one member, you; moving to the cloud is a Workmap Cloud
// feature (ADR 0002).
export function WorkspaceHome() {
  const [info, setInfo] = useState<WorkspaceInfo | null>(null);
  useEffect(() => {
    let live = true;
    fetch(api(""), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => live && setInfo(data))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const maps = useMemo(
    () => workMapTree(brain.processes, (p) => referenceText(p.title)),
    [],
  );
  const empty = !maps.length;
  const [openError, setOpenError] = useState("");
  const openFolder = () => {
    setOpenError("");
    post<{ path: string }>("/reveal").catch((error: Error) =>
      setOpenError(error.message),
    );
  };

  return (
    <section
      className={`workspace-home ${firstView("home") ? "magic-reveal-home" : ""}`}
    >
      <header className="wh-header">
        <div className="wh-title">
          <span className="magic-greeting wh-greeting">{greeting()}</span>
          <div className="wh-name">
            <h1>{info?.name ?? companyName}</h1>
            {info?.cloud ? (
              <span className="wh-tag">
                <Cloud aria-hidden="true" /> Cloud
              </span>
            ) : (
              <span className="wh-tag">
                <Laptop aria-hidden="true" /> Local
              </span>
            )}
          </div>
          <p>
            {info?.description}
            {info && !info.cloud && (
              <>
                {info.description ? " " : ""}A folder on this computer:{" "}
                <code>{info.displayPath}</code>
              </>
            )}
          </p>
          {openError && (
            <p className="wh-error" role="alert">
              {openError}
            </p>
          )}
        </div>
        <div className="wh-actions">
          {info?.cloud && (
            // A copy of the files, to keep or open locally (no sync).
            <a className="pd-button" href={api("/download")} download>
              Download folder
            </a>
          )}
          {info && !info.cloud && (
            <button type="button" className="pd-button" onClick={openFolder}>
              Open folder
            </button>
          )}
          <a
            className="pd-button pd-button-primary"
            href="#/processes/new"
            data-tour="new-workflow"
          >
            <Plus aria-hidden="true" /> New Workmap
          </a>
        </div>
      </header>

      <div className="wh-body">
        <section className="wh-maps" aria-labelledby="wh-maps-title">
          <h2 className="wh-section-title" id="wh-maps-title">
            {empty ? "Example to explore" : "Workmaps"}
            {!empty && (
              <span>
                <Tick id="workmaps-count" value={maps.length} />
              </span>
            )}
          </h2>
          <div className="wh-grid" data-tour="work-maps">
            {/* The top-level Workmaps, like folders: ones nested in another's
                folder show inside it, in the tree. */}
            {(empty
              ? [exampleMap]
              : brain.processes.filter((p) => maps.some((m) => m.key === p.id))
            )
              .map((process) => ({
                process,
                node: empty
                  ? mapNode(exampleMap)
                  : maps.find((m) => m.key === process.id)!,
              }))
              .sort((a, b) =>
                referenceText(a.node.title).localeCompare(
                  referenceText(b.node.title),
                ),
              )
              .map(({ process, node }) => {
                const steps = totalSteps(node);
                const updated =
                  "source" in process && info?.updated[process.source];
                return (
                  <a
                    key={node.key}
                    className={`wh-card ${empty ? "" : processFreshClass(process.id)}`}
                    href={node.href}
                  >
                    <MapPreview process={process} seed={node.key} />
                    <span className="wh-card-text">
                      <span className="wh-card-name">
                        <Workflow aria-hidden="true" />
                        <strong>{referenceText(node.title)}</strong>
                        {empty && <span className="wh-badge">Example</span>}
                      </span>
                      <span className="wh-card-meta">
                        <Tick id={`steps:${node.key}`} value={steps} />{" "}
                        {steps === 1 ? "step" : "steps"}
                        {updated && ` · Updated ${updatedLabel(updated)}`}
                      </span>
                    </span>
                  </a>
                );
              })}
            <a className="wh-card wh-create" href="#/processes/new">
              <span className="wh-create-icon">
                <Plus aria-hidden="true" />
              </span>
              <strong>Create Workmap</strong>
            </a>
          </div>
        </section>

        {/* A cloud workspace's AI access comes with MCP (#50). */}
        {info?.cloud && (
          <aside className="wh-side">
            <CloudSlot name="members" />
          </aside>
        )}
        {!info?.cloud && (
          <aside className="wh-side">
            <UseWithAi info={info} />
            <Members />
          </aside>
        )}
      </div>
    </section>
  );
}

// A small, real picture of the map: how it starts, its steps and states.
// Each card sits a little differently so a page of them doesn't look tiled.
// Node widths in workspace-home.css, so the picture fits the narrowest card.
const nodeWidth = { start: 52, step: 62, state: 44, sub: 62 } as const;
const previewBudget = 270;

function MapPreview({ process, seed }: { process: unknown; seed: string }) {
  const all = previewNodes(process);
  const ends = all.map((_, i) =>
    all
      .slice(0, i + 1)
      .reduce((sum, node) => sum + nodeWidth[node.kind] + 12, -12),
  );
  const nodes = all.filter((_, i) => ends[i] <= previewBudget);
  const hash = [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
  const style = {
    "--wh-shift-x": `${(Math.abs(hash) % 5) * 8 - 16}px`,
    "--wh-shift-y": `${(Math.abs(hash >> 3) % 5) * 6 - 12}px`,
  } as CSSProperties;
  return (
    <span className="wh-preview" aria-hidden="true">
      <span className="wh-preview-row" style={style}>
        {nodes.map((node, i) => (
          <span key={i} className="wh-preview-item">
            {i > 0 && <span className="wh-preview-line" />}
            <span className="wh-node" data-kind={node.kind}>
              {referenceText(node.label)}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="pd-button wh-small"
      onClick={() =>
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        })
      }
    >
      {copied ? "Copied" : label}
    </button>
  );
}

// Local Workmaps are plain files, so there's nothing to connect: start the AI
// in the folder, or point another project at it with WORKMAP.md.
function UseWithAi({ info }: { info: WorkspaceInfo | null }) {
  const folder = info?.displayPath ?? "<your Workmap folder>";
  const command = `cd ${folder.includes(" ") ? `"${folder}"` : folder} && claude`;
  const [choosing, setChoosing] = useState(false);
  const [project, setProject] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LinkResult | null>(null);
  const [error, setError] = useState("");
  const link = () => {
    setBusy(true);
    setError("");
    setResult(null);
    post<LinkResult>("/link", { project })
      .then(setResult)
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };

  return (
    <section className="wh-ai" aria-labelledby="wh-ai-title">
      <div>
        <h2 className="wh-section-title" id="wh-ai-title">
          Use it with your AI
        </h2>
        <p className="wh-muted">
          Your Workmaps are plain files, so there’s nothing to connect. Pick
          one way:
        </p>
      </div>
      <div className="wh-option">
        <h3>
          <Folder aria-hidden="true" /> Work in this folder
        </h3>
        <p>
          Start Claude Code or another AI tool here. It reads AGENTS.md first,
          so it already knows your Workmaps.
        </p>
        <div className="wh-command">
          <code>{command}</code>
          <CopyButton text={command} />
        </div>
      </div>
      <div className="wh-or" role="separator">
        <span>OR</span>
      </div>
      <div className="wh-option">
        <h3>
          <FolderPlus aria-hidden="true" /> Work in another project
        </h3>
        <p>
          Choose a project folder. We add a WORKMAP.md to it, so the AI there
          knows where your Workmaps are and reads them when it needs to.
        </p>
        <ul className="wh-files" aria-label="In the project folder">
          <li className="wh-files-title">In the project folder</li>
          <li>
            <code>WORKMAP.md</code>: where the Workmaps are and what to read
            first
          </li>
          <li>
            <code>CLAUDE.md</code> and <code>AGENTS.md</code>: one line
            pointing to it
          </li>
          <li>
            <code>.claude/settings.json</code>: lets Claude read {folder}
          </li>
        </ul>
        {info && choosing && (
          <form
            className="wh-link-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (project.trim()) link();
            }}
          >
            <label htmlFor="wh-project">Project folder</label>
            <div className="wh-command">
              <input
                id="wh-project"
                value={project}
                onChange={(e) => setProject(e.target.value)}
                placeholder="~/code/my-project"
                autoFocus
                spellCheck={false}
              />
              <button
                type="submit"
                className="pd-button pd-button-primary wh-small"
                disabled={busy || !project.trim()}
              >
                {busy ? "Linking…" : "Link"}
              </button>
            </div>
            {error && (
              <p className="wh-error" role="alert">
                {error}
              </p>
            )}
            {result && (
              <p className="wh-done" role="status">
                {result.changes.length
                  ? `Linked. ${(["created", "updated"] as const)
                      .map((kind) => {
                        const paths = result.changes
                          .filter((c) => c.change === kind)
                          .map((c) => c.path);
                        return paths.length
                          ? `${kind === "created" ? "Added" : "Updated"} ${paths.join(", ")}.`
                          : "";
                      })
                      .filter(Boolean)
                      .join(" ")}`
                  : "Already linked. Nothing to change."}
              </p>
            )}
          </form>
        )}
        <div className="wh-buttons">
          {info && !choosing && (
            <button
              type="button"
              className="pd-button pd-button-primary wh-small"
              onClick={() => setChoosing(true)}
            >
              Choose project folder…
            </button>
          )}
          {info?.workmapFile && (
            <CopyButton text={info.workmapFile} label="Copy WORKMAP.md" />
          )}
        </div>
        <p className="wh-muted wh-hint">
          Or run <code>npx workmap link &lt;project&gt;</code> in this folder.
        </p>
      </div>
    </section>
  );
}

// A local workspace has one member: you. Inviting people needs the cloud.
function Members() {
  return (
    <section className="wh-members" aria-labelledby="wh-members-title">
      <div className="wh-members-head">
        <h2 className="wh-section-title" id="wh-members-title">
          Members &amp; access <span>1 person</span>
        </h2>
        <button
          type="button"
          className="pd-button wh-small"
          disabled
          title="Move this workspace to the cloud to invite people"
        >
          <Lock aria-hidden="true" /> Invite
        </button>
      </div>
      <div className="wh-members-list">
        <div className="wh-member">
          <span className="wh-avatar" aria-hidden="true">
            Y
          </span>
          <span className="wh-member-name">
            <strong>You</strong>
            <span>Owner</span>
          </span>
        </div>
        <div className="wh-members-foot">
          <p>
            To work on these Workmaps with others, move this workspace to the
            cloud.
          </p>
          <CloudSlot
            name="moveToCloud"
            fallback={
              <a
                className="pd-button pd-button-primary wh-small"
                href={cloudUrl}
                target="_blank"
                rel="noreferrer"
              >
                <Cloud aria-hidden="true" /> Move to cloud
              </a>
            }
          />
        </div>
      </div>
    </section>
  );
}
