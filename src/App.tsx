import { Loader } from "@/components/ui/loader";
import "./features/workspace/workspace.css";
import { lazy, Suspense, useSyncExternalStore } from "react";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  StationSidebar,
  blocksLabel,
} from "@/features/workspace/StationSidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ObjectsCanvas } from "@/features/objects/ObjectsCanvas";
import { Departments } from "@/features/departments/Departments";
import { ObjectsList } from "@/features/objects/ObjectsList";
import { Catalogue } from "@/features/catalogue/Catalogue";
import { ObjectDetail } from "@/features/objects/ObjectDetail";
import { objects } from "@/features/objects/map-model";
import { DefinitionEditor } from "@/features/editor/DefinitionEditor";

import { ProcessWorkspace } from "@/features/processes/Processes";
import { WorkMaps } from "@/features/processes/WorkMaps";
import { ProcessDetails } from "@/features/processes/ProcessDetails";
import { Agents } from "@/features/processes/ProcessDirectories";

import { ObjectContext } from "@/features/objects/ObjectContext";
import { objectContextBackground } from "@/features/objects/object-context";
import { Directory } from "@/features/directory/Directory";
import { Dashboard } from "@/features/overview/Dashboard";
import { CloudSlot } from "@/extensions/CloudSlot";

import brain from "@/lib/brain";
import { referenceText } from "@/lib/entity-references.mjs";

const Sources = lazy(() =>
  import("@/features/intelligence/Sources").then((m) => ({
    default: m.Sources,
  })),
);
// The optional Mapping wizard, opened from onboarding's Done screen.
const BusinessMapper = lazy(() =>
  import("@/features/business-mapper/BusinessMapper").then((m) => ({
    default: m.BusinessMapper,
  })),
);
const Onboarding = lazy(() =>
  import("@/features/onboarding/Onboarding").then((m) => ({
    default: m.Onboarding,
  })),
);

const businessMapItems = [
  { label: "Departments", path: "/business-map/departments" },
  { label: "Objects", path: "/business-map/objects" },
  { label: "Properties", path: "/business-map/properties" },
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
    path === "/business-map" ||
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
    /^\/processes\/[a-z][a-z0-9.-]*(?:\/(lifecycle|sipoc|flow|procedure|edit))?$/.test(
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
  if (path === "/business-map/action-groups") return "/business-map/actions";
  if (path === "/business-map/groups") return "/business-map/departments";
  if (path === "/business-map/object-types") return "/business-map/objects";
  if (path === "/business-map") return "/business-map/map";
  return validPaths.has(path) ? path : "/processes";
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
  // A single workflow page shows "Work Maps / <name>" in the breadcrumb.
  const workflowTitle =
    processRoute && processRoute[1] === "new"
      ? "New workflow"
      : processRoute && !["workflows", "agents"].includes(processRoute[1])
        ? referenceText(
            brain.processes.find((p) => p.id === processRoute[1])?.title ??
              "Workflow",
          )
        : null;
  const editingWorkflow = processRoute?.[2] === "edit";
  const isMap = path === "/processes" || path === "/business-map/object-map";
  const isObjects = path === "/business-map/objects";
  const objectRoute = path.match(
    /^\/business-map\/objects\/([^/]+)(?:\/([^/]+))?$/,
  );
  const objectName = objects.find(
    (object) => object.id === objectRoute?.[1],
  )?.name;
  const catalogue =
    path === "/business-map/properties"
      ? "properties"
      : path === "/business-map/link-types"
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
          ? "Work Maps"
          : "Workspace";
  const breadcrumb = isSources
    ? "Sources"
    : path === "/activity"
      ? "Activity"
      : (pageLabel ??
        (directoryRoute
          ? directoryRoute[1]
          : (path.split("/").filter(Boolean).at(-1) ?? "Dashboard")));
  // Onboarding is full screen, outside the workspace shell.
  if (path === "/onboarding")
    return (
      <Suspense fallback={<Loader screen label="Getting set up" />}>
        <Onboarding />
      </Suspense>
    );
  return (
    <TooltipProvider>
      <SidebarProvider className="station-shell">
        <StationSidebar location={path} />
        {!background && <DefinitionEditor />}
        <SidebarInset
          aria-label="Workspace"
          className="station-workspace"
          data-map={isMap}
        >
          <header className="station-breadcrumb">
            <SidebarTrigger />
            <nav aria-label="Breadcrumb">
              {workflowTitle ? (
                <>
                  <a href="#/processes">Work Maps</a>
                  <span aria-hidden="true">/</span>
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
            <div className="station-breadcrumb-actions">
              <CloudSlot name="share" />
            </div>
          </header>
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
              <BusinessMapper />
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
          ) : path === "/processes" ? (
            <WorkMaps />
          ) : path === "/processes/agents" ? (
            <Agents
              agentId={new URLSearchParams(pageLocation.split("?")[1]).get(
                "agent",
              )}
            />
          ) : processRoute?.[1] === "new" ? (
            <ProcessDetails key="new" />
          ) : editingWorkflow ? (
            <ProcessDetails key={processRoute![1]} id={processRoute![1]} />
          ) : processRoute ? (
            <ProcessWorkspace
              key={pageLocation}
              id={processRoute[1]}
              view={processRoute[2]}
              automationId={processRoute[3]}
            />
          ) : objectRoute ? (
            <ObjectDetail
              key={`${objectRoute[1]}/${objectRoute[2] ?? "overview"}`}
              id={objectRoute[1]}
              tab={objectRoute[2]}
            />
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
