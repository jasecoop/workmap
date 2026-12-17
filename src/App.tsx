import { Loader } from "@/components/ui/loader";
import "./features/workspace/workspace.css";
import { lazy, Suspense, useSyncExternalStore } from "react";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  WorkmapNav,
  blocksLabel,
  hasPanel,
} from "@/features/workspace/WorkmapNav";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ObjectsCanvas } from "@/features/objects/ObjectsCanvas";
import { Departments } from "@/features/departments/Departments";
import { ObjectsList } from "@/features/objects/ObjectsList";
import { Catalogue } from "@/features/catalogue/Catalogue";
import { PropertiesList } from "@/features/catalogue/PropertiesList";
import { BlockDialogs } from "@/features/editor/BlockDialogs";
import {
  ActionView,
  DepartmentView,
  LinkView,
  ObjectView,
  PropertyView,
} from "@/features/views/ViewPages";
import { objects } from "@/features/objects/map-model";
import { DefinitionEditor } from "@/features/editor/DefinitionEditor";

import { ProcessWorkspace } from "@/features/processes/Processes";
import { WorkspaceHome } from "@/features/processes/WorkspaceHome";
import { exampleMap, exampleMapId } from "@/features/processes/example-map";
import { ProcessDetails } from "@/features/processes/ProcessDetails";
import { ProcessWizard } from "@/features/wizard/ProcessWizard";
import { Agents } from "@/features/processes/ProcessDirectories";

import { ObjectContext } from "@/features/objects/ObjectContext";
import { objectContextBackground } from "@/features/objects/object-context";
import { Directory } from "@/features/directory/Directory";
import { Dashboard } from "@/features/overview/Dashboard";
import { CloudSlot, cloudUrl } from "@/extensions/CloudSlot";
import { Tour } from "@/features/tour/Tour";
import { MagicLayer } from "@/features/magic/MagicLayer";
import {
  ArrowLeft,
  ArrowRight,
  Link2,
  List,
  Users,
} from "lucide-react";
import {
  processHref,
  processTrail,
} from "@/features/processes/process-navigation";

import brain, { sharedWorkmap, viewOnly } from "@/lib/brain";
import { referenceText } from "@/lib/entity-references.mjs";

const Sources = lazy(() =>
  import("@/features/intelligence/Sources").then((m) => ({
    default: m.Sources,
  })),
);
// The optional Mapping wizard, opened from onboarding's Done screen.
const Workmapper = lazy(() =>
  import("@/features/workmapper/Workmapper").then((m) => ({
    default: m.Workmapper,
  })),
);
const Onboarding = lazy(() =>
  import("@/features/onboarding/Onboarding").then((m) => ({
    default: m.Onboarding,
  })),
);

const businessMapItems = [
  { label: "Objects", path: "/business-map/objects" },
  { label: "Properties", path: "/business-map/properties" },
  { label: "Areas", path: "/business-map/departments" },
  { label: "Links", path: "/business-map/link-types" },
  { label: "Actions", path: "/business-map/actions" },
];

const mainItems = [
  { label: "Tools", path: "/tools" },
  { label: "Skills", path: "/skills" },
  { label: "Assets", path: "/assets" },
  { label: "People", path: "/people" },
];
const overviewItems = [{ label: "Dashboard", path: "/dashboard" }];
const processItems = [{ label: "Agents", path: "/processes/agents" }];

const validPaths = new Set([
  "/onboarding",
  "/activity",
  "/intelligence/sources",
  "/business-map",
  "/business-map/map",
  "/business-map/object-map",
  "/business-map/mapper",
  ...businessMapItems.map((item) => item.path),
  ...mainItems.map((item) => item.path),
  ...processItems.map((item) => item.path),
  ...overviewItems.map((item) => item.path),
]);

// One map page stays mounted while its Details open and close (the sheet
// slides over it) and while it moves between sub-processes (it follows `in`
// itself). Any other change to the link opens it afresh.
function mapKey(location: string) {
  const [path, query = ""] = location.split("?");
  const params = new URLSearchParams(query);
  params.delete("in");
  return `${path.replace(/\/edit$/, "")}?${params}`;
}
function subscribeToNavigation(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

function currentPath() {
  const [path, query] = window.location.hash.slice(1).split("?");
  if (
    path === "/processes" ||
    path === "/processes/workflows" ||
    path === "/business-map/map" ||
    path === "/processes/automations" ||
    !path
  )
    return "/processes";
  if (
    /^\/business-map\/objects\/[a-z][a-z0-9.-]*(?:\/(overview|properties|links|actions))?$/.test(
      path,
    )
  )
    return query ? `${path}?${query}` : path;
  if (
    /^\/processes\/[a-z][a-z0-9.-]*(?:\/(lifecycle|sipoc|flow|procedure|edit|details))?$/.test(
      path,
    )
  )
    return query ? `${path}?${query}` : path;
  if (
    /^\/processes\/[a-z][a-z0-9.-]*\/automation\/[a-z][a-z0-9.-]*$/.test(path)
  )
    return path;
  if (/^\/(tools|skills|assets|people)\/[a-z][a-z0-9.-]*$/.test(path))
    return path;
  // A building block's own page: a department, property, link or action.
  if (
    /^\/business-map\/(departments|properties|link-types|actions)\/[A-Za-z0-9._-]+$/.test(
      path,
    )
  )
    return path;
  if (path === "/business-map/action-groups") return "/business-map/actions";
  if (path === "/business-map/groups") return "/business-map/departments";
  if (path === "/business-map/object-types") return "/business-map/objects";
  // Building blocks opens on Objects; the old Overview page is gone.
  if (path === "/business-map" || path === "/business-map/overview")
    return "/business-map/objects";
  return validPaths.has(path) ? path : "/processes";
}

// The kind shown in the top bar on a building block's own page.
const viewKinds = {
  departments: { label: "Area", icon: Users },
  objects: { label: "Object", icon: List },
  properties: { label: "Property", icon: List },
  "link-types": { label: "Link", icon: Link2 },
  actions: { label: "Action", icon: ArrowRight },
} as const;
function viewKindOf(path: string, view: RegExpMatchArray | null) {
  if (view) return viewKinds[view[1] as keyof typeof viewKinds];
  if (/^\/business-map\/objects\/[^/]+/.test(path)) return viewKinds.objects;
  return null;
}

export function App() {
  const location = useSyncExternalStore(subscribeToNavigation, currentPath);
  const background = useSyncExternalStore(
    subscribeToNavigation,
    objectContextBackground,
  );
  const pageLocation = background || location;
  const requestedPath = pageLocation.split("?")[0];
  const path = requestedPath;
  const directoryRoute = path.match(
    /^\/(tools|skills|assets|people)(?:\/([^/]+))?$/,
  );
  const processRoute = path.match(
    /^\/processes\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/,
  );
  // A single workflow page shows "Workmaps / <name>" in the breadcrumb.
  const workflowTitle =
    processRoute && processRoute[1] === "new"
      ? "New process"
      : processRoute && !["workflows", "agents"].includes(processRoute[1])
        ? referenceText(
            (processRoute[1] === exampleMapId
              ? exampleMap
              : brain.processes.find((p) => p.id === processRoute[1])
            )?.title ?? "Workflow",
          )
        : null;
  const editingWorkflow = processRoute?.[2] === "edit";
  // A map page (and its Details, which slide up over the map) runs edge to
  // edge: no top bar, the map carries its own path, view switch and Share.
  const fullMap =
    !!workflowTitle &&
    processRoute![1] !== "new" &&
    processRoute![2] !== "automation";
  // The processes opened on the way to this one (the map's ?via= trail),
  // for the breadcrumb and the back arrow.
  const workflowTrail = workflowTitle
    ? processTrail().filter(
        (id) =>
          brain.processes.find((p) => p.id === id)?.process_role !==
          "company-root",
      )
    : [];
  const backHref = workflowTrail.length
    ? processHref(workflowTrail.at(-1)!, workflowTrail.slice(0, -1))
    : "#/processes";
  const isMap = path === "/processes" || path === "/business-map/object-map";
  const isObjects = path === "/business-map/objects";
  // A building block's own page (an object's lives at objects/<id>).
  const viewRoute = path.match(
    /^\/business-map\/(departments|properties|link-types|actions)\/([^/]+)$/,
  );
  const viewKind = viewKindOf(path, viewRoute);
  const objectRoute = path.match(
    /^\/business-map\/objects\/([^/]+)(?:\/([^/]+))?$/,
  );
  const objectName = objects.find(
    (object) => object.id === objectRoute?.[1],
  )?.name;
  const catalogue =
    path === "/business-map/link-types"
        ? "link-types"
        : path === "/business-map/actions"
          ? "actions"
          : null;
  const pageLabel = objectRoute
    ? "Objects"
    : path === "/processes"
      ? "Overview"
      : path === "/business-map/mapper"
        ? "Mapping"
        : path === "/processes/agents"
          ? "Agents"
          : processRoute
            ? "Processes"
            : businessMapItems.find((item) => item.path === path)?.label;
  const isSources = path === "/intelligence/sources";
  const section = isSources
    ? "Intelligence"
    : path === "/processes/agents" ||
        /^\/(tools|skills|assets|people)(?:\/|$)/.test(path)
      ? "Resources"
      : path.startsWith("/business-map")
        ? blocksLabel
        : path.startsWith("/processes")
          ? "Workmaps"
          : "Workspace";
  const breadcrumb = isSources
    ? "Sources"
    : path === "/activity"
      ? "Activity"
      : (pageLabel ??
        (directoryRoute
          ? directoryRoute[1]
          : (path.split("/").filter(Boolean).at(-1) ?? "Dashboard")));
  // A Workmap link shows its Workmap and the processes inside it, nothing
  // else: no workspace menu, panel or editing (ADR 0002).
  if (viewOnly) {
    const shown =
      processRoute && brain.processes.some((p) => p.id === processRoute[1])
        ? processRoute[1]
        : sharedWorkmap!;
    if (!processRoute || processRoute[1] !== shown)
      queueMicrotask(() => window.location.replace(`#/processes/${shown}`));
    return (
      <TooltipProvider>
        <SidebarProvider className="station-shell" defaultOpen={false}>
          <SidebarInset
            aria-label="Shared Workmap"
            className="station-workspace"
            data-full-map="true"
          >
            <ProcessWorkspace
              key={mapKey(pageLocation)}
              id={shown}
              view={processRoute?.[1] === shown ? processRoute[2] : undefined}
            />
          </SidebarInset>
        </SidebarProvider>
        <a className="link-made-with" href={cloudUrl} target="_blank" rel="noreferrer">
          Made with Workmap
        </a>
      </TooltipProvider>
    );
  }
  // Onboarding is full screen, outside the workspace shell.
  if (path === "/onboarding")
    return (
      <Suspense fallback={<Loader screen label="Getting set up" />}>
        <Onboarding />
      </Suspense>
    );
  return (
    <TooltipProvider>
      <MagicLayer />
      <SidebarProvider className="station-shell">
        <WorkmapNav location={path} />
        <Tour path={path} />
        {!background && <DefinitionEditor />}
        {!background && <BlockDialogs />}
        <SidebarInset
          aria-label="Workspace"
          className="station-workspace"
          data-map={isMap}
          data-full-map={fullMap ? "true" : undefined}
        >
          {/* On a process page the map's own breadcrumb shows the path, so
              the top bar keeps only its actions. */}
          {!fullMap && (
          <header
            className="station-breadcrumb"
            data-process={viewKind ? "true" : undefined}
          >
            {hasPanel(path) && <SidebarTrigger />}
            <nav aria-label="Breadcrumb">
              {workflowTitle ? (
                <>
                  <a
                    className="station-back"
                    href={editingWorkflow ? `#/processes/${processRoute![1]}` : backHref}
                    aria-label="Back"
                  >
                    <ArrowLeft aria-hidden="true" />
                  </a>
                  <a href="#/processes">Workmaps</a>
                  <span aria-hidden="true">/</span>
                  {workflowTrail.map((id, i) => (
                    <span key={id} className="station-crumb">
                      <a href={processHref(id, workflowTrail.slice(0, i))}>
                        {referenceText(
                          brain.processes.find((p) => p.id === id)?.title ?? "",
                        )}
                      </a>
                      <span aria-hidden="true">/</span>
                    </span>
                  ))}
                  {editingWorkflow ? (
                    <>
                      <a href={`#/processes/${processRoute![1]}`}>
                        {workflowTitle}
                      </a>
                      <span aria-hidden="true">/</span>
                      <span>Edit</span>
                    </>
                  ) : (
                    <span>{workflowTitle}</span>
                  )}
                </>
              ) : path === "/processes" ? (
                <span>Workmaps</span>
              ) : (
                <>
                  <span>{section}</span>
                  <span aria-hidden="true">/</span>
                  {objectRoute ? (
                    <>
                      <a href="#/business-map/objects">Objects</a>
                      <span aria-hidden="true">/</span>
                      <span>{objectName ?? "Object"}</span>
                    </>
                  ) : (
                    <span>{breadcrumb}</span>
                  )}
                </>
              )}
            </nav>
            {viewKind && (
              <span className="station-kind">
                <viewKind.icon aria-hidden="true" />
                {viewKind.label}
              </span>
            )}
            <div className="station-breadcrumb-actions">
              <CloudSlot name="share" />
            </div>
          </header>
          )}
          {isSources ? (
            <Suspense fallback={<Loader label="Loading sources" />}>
              <Sources />
            </Suspense>
          ) : path === "/dashboard" ? (
            <Dashboard />
          ) : path === "/activity" ? (
            <CloudSlot name="activity" variant="page" />
          ) : path === "/business-map/mapper" ? (
            <Suspense fallback={<Loader label="Loading Mapping" />}>
              <Workmapper />
            </Suspense>
          ) : directoryRoute ? (
            <Directory
              key={directoryRoute[1]}
              kind={
                directoryRoute[1] as "tools" | "skills" | "assets" | "people"
              }
              id={directoryRoute[2]}
            />
          ) : path === "/business-map/departments" ? (
            <Departments />
          ) : path === "/business-map/properties" ? (
            <PropertiesList />
          ) : path === "/processes" ? (
            <WorkspaceHome />
          ) : path === "/processes/agents" ? (
            <Agents
              agentId={new URLSearchParams(pageLocation.split("?")[1]).get(
                "agent",
              )}
            />
          ) : processRoute?.[1] === "new" && processRoute[2] === "details" ? (
            <ProcessDetails key="new" />
          ) : processRoute?.[1] === "new" ? (
            <ProcessWizard />
          ) : processRoute ? (
            <ProcessWorkspace
              key={mapKey(pageLocation)}
              id={processRoute[1]}
              view={processRoute[2]}
              automationId={processRoute[3]}
              processOverride={
                processRoute[1] === exampleMapId ? exampleMap : undefined
              }
            />
          ) : objectRoute ? (
            <ObjectView key={objectRoute[1]} id={objectRoute[1]} />
          ) : viewRoute?.[1] === "departments" ? (
            <DepartmentView key={viewRoute[2]} id={viewRoute[2]} />
          ) : viewRoute?.[1] === "properties" ? (
            <PropertyView
              key={viewRoute[2]}
              id={decodeURIComponent(viewRoute[2])}
            />
          ) : viewRoute?.[1] === "link-types" ? (
            <LinkView key={viewRoute[2]} id={viewRoute[2]} />
          ) : viewRoute?.[1] === "actions" ? (
            <ActionView key={viewRoute[2]} id={viewRoute[2]} />
          ) : path === "/business-map/object-map" ? (
            <ObjectsCanvas />
          ) : isObjects ? (
            <ObjectsList />
          ) : catalogue ? (
            <Catalogue key={catalogue} kind={catalogue} />
          ) : (
            <div className="flex-1" />
          )}
        </SidebarInset>
        {background && <ObjectContext location={location} />}
      </SidebarProvider>
    </TooltipProvider>
  );
}
