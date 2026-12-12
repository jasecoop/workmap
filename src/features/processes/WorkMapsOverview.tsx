import { useMemo, useState, type CSSProperties } from "react";
import { ChevronRight, Folder, Plus, Workflow } from "lucide-react";
import brain from "@/lib/brain";
import { referenceText } from "@/lib/entity-references.mjs";
import { SubprocessIcon } from "./SubprocessIcon";
import { exampleMap } from "./example-map";
import {
  countLabel,
  mapNode,
  workMapTree,
  type WorkMapNode,
} from "./work-map-tree.mjs";
import "./process-details.css";
import "./work-maps-overview.css";

// Workmaps: what a work map is, then every map with the sub-processes inside
// it. The page is its own tree, so the sidebar panel stays closed here and
// opens once you're inside a map.
export function WorkMapsOverview() {
  const tree = useMemo(
    () => workMapTree(brain.processes, (p) => referenceText(p.title)),
    [],
  );
  const empty = !tree.length;
  const example = useMemo(() => mapNode(exampleMap), []);
  return (
    <section className="work-maps-overview">
      <div className="wmo-heading">
        <div>
          <h1>Workmaps</h1>
          <p>
            Each work map shows how one piece of work gets done, step by step.
          </p>
        </div>
        <a
          className="pd-button pd-button-primary"
          href="#/processes/new"
          data-tour="new-workflow"
        >
          <Plus aria-hidden="true" /> New map
        </a>
      </div>
      <ul className="wmo-intro" aria-label="About work maps">
        <li>
          <span className="wmo-intro-icon">
            <Workflow aria-hidden="true" />
          </span>
          <strong>Map how work gets done</strong>
          <span>Steps, who does them, and the tools they use.</span>
        </li>
        <li>
          <span className="wmo-intro-icon">
            <SubprocessIcon />
          </span>
          <strong>Zoom into the detail</strong>
          <span>Any step can open into a map of its own.</span>
        </li>
        <li>
          <span className="wmo-intro-icon">
            <Folder aria-hidden="true" />
          </span>
          <strong>Saved as plain files</strong>
          <span>Each map is a folder you, your team and AI can read.</span>
        </li>
      </ul>
      {empty && (
        <div className="wmo-empty">
          <span className="wmo-empty-icon">
            <Workflow aria-hidden="true" />
          </span>
          <h2>You don’t have any work maps yet</h2>
          <p>Pick one piece of work you do often and map it step by step.</p>
          <div className="wmo-empty-actions">
            <a className="pd-button pd-button-primary" href="#/processes/new">
              <Plus aria-hidden="true" /> Create your first map
            </a>
            <a className="pd-button" href={example.href}>
              Open the example
            </a>
          </div>
        </div>
      )}
      <MapTable
        label={empty ? "Example to explore" : "All work maps"}
        nodes={empty ? [example] : tree}
        example={empty}
      />
    </section>
  );
}

function MapTable({
  label,
  nodes,
  example,
}: {
  label: string;
  nodes: WorkMapNode[];
  example: boolean;
}) {
  // Maps with sub-processes start open, so the page shows the whole tree.
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const toggle = (key: string) =>
    setClosed((prev) => ({ ...prev, [key]: !prev[key] }));
  return (
    <div className="wmo-table" role="table" aria-label={label}>
      <div className="wmo-row wmo-head" role="row">
        <span role="columnheader">{label}</span>
        <span role="columnheader">Department</span>
        <span role="columnheader">Owner</span>
        <span role="columnheader">Steps</span>
      </div>
      <div role="rowgroup" data-tour="work-maps">
        {nodes.map((node) => (
          <MapRows
            key={node.key}
            node={node}
            depth={0}
            closed={closed}
            toggle={toggle}
            example={example}
            processId={node.key}
          />
        ))}
      </div>
    </div>
  );
}

function MapRows({
  node,
  depth,
  closed,
  toggle,
  example,
  processId,
}: {
  node: WorkMapNode;
  depth: number;
  closed: Record<string, boolean>;
  toggle: (key: string) => void;
  example: boolean;
  processId: string;
}) {
  const process =
    brain.processes.find((p) => p.id === processId) ??
    (processId === exampleMap.id ? exampleMap : undefined);
  const group = brain.groups.find((g) => g.id === process?.group);
  const subs = node.children.filter((child) => child.kind === "sub");
  const open = subs.length > 0 && !closed[node.key];
  const title = referenceText(node.title);
  return (
    <>
      <div className="wmo-row" role="row" data-depth={depth}>
        <span
          role="cell"
          className="wmo-name"
          style={
            { paddingLeft: depth * 24, "--wmo-depth": depth } as CSSProperties
          }
        >
          {subs.length ? (
            <button
              type="button"
              className="wmo-toggle"
              aria-expanded={open}
              aria-label={`${open ? "Hide" : "Show"} what’s inside ${title}`}
              onClick={() => toggle(node.key)}
            >
              <ChevronRight
                data-open={open ? "true" : undefined}
                aria-hidden="true"
              />
            </button>
          ) : (
            <span className="wmo-toggle" aria-hidden="true" />
          )}
          <a href={node.href}>
            {node.kind === "map" ? (
              <Workflow aria-hidden="true" />
            ) : (
              <SubprocessIcon />
            )}
            <span>{title}</span>
          </a>
          {example && depth === 0 && <span className="wmo-badge">Example</span>}
        </span>
        <span role="cell" className="wmo-department">
          {depth === 0 && group && (
            <>
              <i style={{ background: group.color }} aria-hidden="true" />
              {group.name}
            </>
          )}
        </span>
        <span role="cell">{depth === 0 ? process?.owner || "—" : ""}</span>
        <span role="cell" className="wmo-count">
          {countLabel(node)}
        </span>
      </div>
      {open &&
        subs.map((sub) => (
          <MapRows
            key={sub.key}
            node={sub}
            depth={depth + 1}
            closed={closed}
            toggle={toggle}
            example={example}
            processId={processId}
          />
        ))}
    </>
  );
}
