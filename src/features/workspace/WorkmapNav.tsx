import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Blocks,
  Bot,
  Box,
  Brain,
  Building2,
  ChevronRight,
  CirclePlay,
  Database,
  History,
  Image,
  LayoutGrid,
  Library,
  Link2,
  ListChecks,
  Map as MapIcon,
  Plus,
  Search,
  Sparkles,
  Tag,
  Users,
  Workflow,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import brain, {
  companies,
  companyId,
  companyName,
  switchCompany,
} from "@/lib/brain";
import { referenceText } from "@/lib/entity-references.mjs";
import { startTour } from "@/features/tour/tour-store";
import { SubprocessIcon } from "@/features/processes/SubprocessIcon";
import { exampleMap } from "@/features/processes/example-map";
import {
  pathTo,
  workMapTree,
  type WorkMapNode,
} from "@/features/processes/work-map-tree.mjs";
import "./workmap-nav.css";

// The name for the departments, objects, properties, links and actions that
// maps are built from (the ontology). Interim until the name is decided.
export const blocksLabel = "Building blocks";

type Section = "maps" | "blocks" | "resources" | "intelligence";
type Link = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** How many there are, shown at the end of the link. */
  count?: () => number;
};

const sectionLinks: Record<Exclude<Section, "maps">, Link[]> = {
  blocks: [
    { label: "Overview", href: "/business-map/overview", icon: LayoutGrid },
    {
      label: "Areas",
      href: "/business-map/departments",
      icon: Building2,
      count: () => brain.groups.length,
    },
    {
      label: "Objects",
      href: "/business-map/objects",
      icon: Box,
      count: () => brain.objects.length,
    },
    {
      label: "Properties",
      href: "/business-map/properties",
      icon: Tag,
      count: () =>
        brain.objects.reduce((n, o) => n + o.properties.length, 0),
    },
    {
      label: "Links",
      href: "/business-map/link-types",
      icon: Link2,
      count: () => brain.relationships.length,
    },
    {
      label: "Actions",
      href: "/business-map/actions",
      icon: CirclePlay,
      count: () => brain.actions.length,
    },
  ],
  resources: [
    { label: "Tools", href: "/tools", icon: Wrench },
    { label: "Skills", href: "/skills", icon: Sparkles },
    { label: "Assets", href: "/assets", icon: Image },
    { label: "Agents", href: "/processes/agents", icon: Bot },
    { label: "People", href: "/people", icon: Users },
  ],
  intelligence: [
    { label: "Sources", href: "/intelligence/sources", icon: Database },
  ],
};
const sectionTitle = {
  maps: "Workmaps",
  blocks: blocksLabel,
  resources: "Resources",
  intelligence: "Intelligence",
};

const within = (path: string, target: string) =>
  path === target || path.startsWith(target + "/");

export function sectionOf(path: string): Section | null {
  if (sectionLinks.resources.some((l) => within(path, l.href)))
    return "resources";
  if (path.startsWith("/business-map")) return "blocks";
  if (path.startsWith("/intelligence")) return "intelligence";
  if (path.startsWith("/processes")) return "maps";
  return null;
}

// The Workmaps page lists every map itself, so the panel only opens once
// you're inside one.
export function hasPanel(path: string) {
  const section = sectionOf(path);
  if (!section) return false;
  if (section === "maps") return /^\/processes\/(?!new$)[^/]+/.test(path);
  return true;
}

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  // The map announces when it moves into a sub-process without a new page.
  window.addEventListener("workmap:focus", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("workmap:focus", onChange);
  };
}
const currentHash = () => window.location.hash;

export function WorkmapNav({ location }: { location: string }) {
  const path = location.split("?")[0];
  const section = sectionOf(path);
  const { open, isMobile, openMobile, setOpenMobile } = useSidebar();
  const panelOpen = hasPanel(path) && (isMobile ? openMobile : open);
  const close = () => {
    if (isMobile) setOpenMobile(false);
  };
  const railItem = (
    id: Section,
    label: string,
    href: string,
    Icon: LucideIcon,
    tour?: string,
  ) => (
    <a
      key={id}
      href={"#" + href}
      className="workmap-rail-item"
      data-active={section === id ? "true" : undefined}
      aria-current={section === id ? "page" : undefined}
      data-tour={tour}
    >
      <span className="workmap-rail-icon">
        <Icon aria-hidden="true" />
      </span>
      <span>{label}</span>
    </a>
  );
  const railButton = (
    label: string,
    href: string,
    Icon: LucideIcon,
    onClick?: () => void,
  ) => (
    <a
      key={label}
      href={"#" + href}
      className="workmap-rail-button"
      aria-label={label}
      title={label}
      data-active={!onClick && path === href ? "true" : undefined}
      onClick={onClick}
    >
      <Icon aria-hidden="true" />
    </a>
  );
  return (
    <div className="workmap-nav" data-panel={panelOpen ? "true" : undefined}>
      <nav className="workmap-rail" aria-label="Main navigation">
        <label className="workmap-rail-company" title={companyName}>
          <Building2 aria-hidden="true" />
          <span className="sr-only">Company</span>
          {companies.length > 1 && (
            <select
              value={companyId}
              onChange={(e) => switchCompany(e.target.value)}
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </label>
        {railItem("maps", "Workmaps", "/processes", MapIcon)}
        <span className="workmap-rail-divider" aria-hidden="true" />
        {railItem(
          "blocks",
          "Blocks",
          "/business-map/overview",
          Blocks,
          "blocks",
        )}
        {railItem("resources", "Resources", "/tools", Library, "resources")}
        {railItem(
          "intelligence",
          "Intelligence",
          "/intelligence/sources",
          Brain,
        )}
        <div className="workmap-rail-footer">
          {railButton("Activity", "/activity", History)}
          {railButton("Onboarding", "/onboarding", ListChecks)}
          {railButton("Take the tour", "/processes", Sparkles, startTour)}
        </div>
      </nav>
      {panelOpen && section && (
        <aside
          className="workmap-panel"
          aria-label={sectionTitle[section]}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) close();
          }}
        >
          {section === "maps" ? (
            <MapsPanel />
          ) : (
            <>
              <div className="workmap-panel-header">
                <h2>{sectionTitle[section]}</h2>
              </div>
              <ul className="workmap-panel-links">
                {sectionLinks[section].map((link) => (
                  <li key={link.href}>
                    <a
                      href={"#" + link.href}
                      data-active={within(path, link.href) ? "true" : undefined}
                      aria-current={
                        within(path, link.href) ? "page" : undefined
                      }
                    >
                      <link.icon aria-hidden="true" />
                      <span>{link.label}</span>
                      {link.count && (
                        <small className="workmap-panel-count">
                          {link.count()}
                        </small>
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      )}
    </div>
  );
}

function MapsPanel() {
  const hash = useSyncExternalStore(subscribeToHash, currentHash);
  const [query, setQuery] = useState<string | null>(null);
  const tree = useMemo(
    () =>
      workMapTree(
        brain.processes.length ? brain.processes : [exampleMap],
        (p) => referenceText(p.title),
      ),
    [],
  );
  const path = pathTo(tree, hash);
  const current = path.at(-1);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const isOpen = (key: string) => opened[key] ?? path.includes(key);
  const toggle = (key: string) =>
    setOpened((prev) => ({ ...prev, [key]: !isOpen(key) }));
  const needle = query?.trim().toLowerCase() ?? "";
  const shown = needle
    ? tree.filter((node) =>
        referenceText(node.title).toLowerCase().includes(needle),
      )
    : tree;
  return (
    <>
      <div className="workmap-panel-header">
        {query === null ? (
          <>
            <h2>
              <a href="#/processes">Workmaps</a>
            </h2>
            <button
              type="button"
              className="workmap-panel-action"
              aria-label="Search work maps"
              onClick={() => setQuery("")}
            >
              <Search aria-hidden="true" />
            </button>
            <a
              className="workmap-panel-action"
              href="#/processes/new"
              aria-label="New work map"
              title="New work map"
            >
              <Plus aria-hidden="true" />
            </a>
          </>
        ) : (
          <div className="workmap-panel-search">
            <Search aria-hidden="true" />
            <input
              autoFocus
              type="search"
              aria-label="Search work maps"
              placeholder="Search work maps"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery(null);
              }}
            />
            <button
              type="button"
              className="workmap-panel-action"
              aria-label="Close search"
              onClick={() => setQuery(null)}
            >
              <X aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <ul className="workmap-tree" role="tree" aria-label="Work maps">
        {shown.map((node) => (
          <TreeRow
            key={node.key}
            node={node}
            current={current}
            isOpen={isOpen}
            toggle={toggle}
          />
        ))}
      </ul>
      {needle && !shown.length && (
        <p className="workmap-panel-empty">No matching work maps.</p>
      )}
    </>
  );
}

function TreeRow({
  node,
  current,
  isOpen,
  toggle,
}: {
  node: WorkMapNode;
  current: string | undefined;
  isOpen: (key: string) => boolean;
  toggle: (key: string) => void;
}) {
  // The tree lists maps and their sub-processes only; steps stay on the map.
  const subs = node.children.filter((child) => child.kind === "sub");
  const expandable = subs.length > 0;
  const expanded = expandable && isOpen(node.key);
  return (
    <li
      role="treeitem"
      aria-expanded={expandable ? expanded : undefined}
      aria-selected={current === node.key}
    >
      <div
        className="workmap-tree-row"
        data-current={current === node.key ? "true" : undefined}
      >
        {expandable ? (
          <button
            type="button"
            className="workmap-tree-toggle"
            aria-label={`${expanded ? "Close" : "Open"} ${referenceText(node.title)}`}
            onClick={() => toggle(node.key)}
          >
            <ChevronRight
              data-open={expanded ? "true" : undefined}
              aria-hidden="true"
            />
          </button>
        ) : (
          <span className="workmap-tree-toggle" aria-hidden="true" />
        )}
        <a href={node.href} data-kind={node.kind}>
          {node.kind === "map" ? (
            <Workflow aria-hidden="true" />
          ) : (
            <SubprocessIcon />
          )}
          <span>{referenceText(node.title)}</span>
        </a>
      </div>
      {expanded && (
        <ul role="group">
          {subs.map((child) => (
            <TreeRow
              key={child.key}
              node={child}
              current={current}
              isOpen={isOpen}
              toggle={toggle}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
