import { useState } from "react";
import {
  Brain,
  History,
  Building2,
  ChevronDown,
  ChevronsUpDown,
  Blocks,
  LayoutDashboard,
  ListChecks,
  Sparkles,
  Map as MapIcon,
  Library,
  type LucideIcon,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuAction,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  useSidebar,
} from "@/components/ui/sidebar";
import { companies, companyId, switchCompany } from "@/lib/brain";
import { startTour } from "@/features/tour/tour-store";
import "./station-sidebar.css";
// The name for the departments, objects, properties, links and actions that
// maps are built from (the ontology). Interim until the name is decided.
export const blocksLabel = "Building blocks";
const blockLinks = [
  ["Departments", "/business-map/departments"],
  ["Objects", "/business-map/objects"],
  ["Properties", "/business-map/properties"],
  ["Links", "/business-map/link-types"],
  ["Actions", "/business-map/actions"],
];
export function StationSidebar({ location }: { location: string }) {
  const path = location.split("?")[0];
  const [blocksOpen, setBlocksOpen] = useState(true);
  const [resourcesOpen, setResourcesOpen] = useState(true);
  const [intelligenceOpen, setIntelligenceOpen] = useState(true);
  const resourceLinks = [
    ["Tools", "/tools"],
    ["Skills", "/skills"],
    ["Assets", "/assets"],
    ["Agents", "/processes/agents"],
    ["People", "/people"],
  ];
  const intelligenceLinks = [["Sources", "/intelligence/sources"]];
  const resourceActive = resourceLinks.some(
    ([, target]) => path === target || path.startsWith(target + "/"),
  );
  const { isMobile, setOpenMobile } = useSidebar();
  const close = () => {
    if (isMobile) setOpenMobile(false);
  };
  function item(
    label: string,
    target: string,
    Icon: LucideIcon,
    active = path === target || path.startsWith(target + "/"),
  ) {
    return (
      <SidebarMenuItem key={target}>
        <SidebarMenuButton
          render={
            <a
              href={"#" + target}
              aria-current={active ? "page" : undefined}
              onClick={close}
            />
          }
          isActive={active}
        >
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }
  // Work Maps is one screen: the main map with every workflow beneath it.
  // A single workflow's map belongs to it too.
  const mapsActive =
    path.startsWith("/processes") && path !== "/processes/agents";
  const linkActive = (target: string) =>
    path === target || path.startsWith(target + "/");
  // An expandable section: the label opens its first page, the chevron
  // shows or hides its pages.
  function section(
    label: string,
    Icon: LucideIcon,
    links: string[][],
    open: boolean,
    setOpen: (open: boolean) => void,
    active: boolean,
    itemActive: (target: string) => boolean = linkActive,
    tour?: string,
  ) {
    return (
      <Collapsible
        key={label}
        open={open}
        onOpenChange={setOpen}
        render={<SidebarMenuItem data-tour={tour} />}
      >
        <SidebarMenuButton
          render={
            <a
              href={"#" + links[0][1]}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                setOpen(true);
                close();
              }}
            />
          }
          isActive={active}
        >
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </SidebarMenuButton>
        <CollapsibleTrigger
          render={<SidebarMenuAction aria-label={`Toggle ${label} menu`} />}
        >
          <ChevronDown className={open ? "station-sidebar-expanded" : ""} />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenuSub>
            {links.map(([name, target]) => (
              <SidebarMenuSubItem key={target}>
                <SidebarMenuSubButton
                  render={
                    <a
                      href={"#" + target}
                      aria-current={itemActive(target) ? "page" : undefined}
                      onClick={close}
                    />
                  }
                  isActive={itemActive(target)}
                >
                  <span>{name}</span>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            ))}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    );
  }
  return (
    <Sidebar collapsible="offcanvas" className="station-sidebar">
      <SidebarHeader className="station-sidebar-header">
        <div className="station-sidebar-company">
          <span className="station-sidebar-mark">
            <Building2 size={18} />
          </span>
          <div>
            <label htmlFor="company-switcher" className="sr-only">
              Company
            </label>
            <select
              id="company-switcher"
              value={companyId}
              onChange={(e) => switchCompany(e.target.value)}
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <span>Workmap</span>
          </div>
          <ChevronsUpDown
            className="station-sidebar-chevron"
            size={14}
            aria-hidden="true"
          />
        </div>
      </SidebarHeader>
      <SidebarContent className="station-sidebar-content">
        <nav aria-label="Main navigation">
          <SidebarGroup className="station-sidebar-primary">
            <SidebarMenu>
              {item("Work Maps", "/processes", MapIcon, mapsActive)}
            </SidebarMenu>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarMenu>
              {section(
                blocksLabel,
                Blocks,
                blockLinks,
                blocksOpen,
                setBlocksOpen,
                path.startsWith("/business-map"),
                linkActive,
                "blocks",
              )}
              {section(
                "Resources",
                Library,
                resourceLinks,
                resourcesOpen,
                setResourcesOpen,
                resourceActive,
                linkActive,
                "resources",
              )}
              {section(
                "Intelligence",
                Brain,
                intelligenceLinks,
                intelligenceOpen,
                setIntelligenceOpen,
                intelligenceLinks.some(([, target]) => linkActive(target)),
              )}
            </SidebarMenu>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarFooter className="station-sidebar-footer">
        <nav aria-label="Workspace navigation">
          <SidebarMenu>
            {item("Dashboard", "/dashboard", LayoutDashboard)}
            {item("Activity", "/activity", History)}
            {item("Onboarding", "/onboarding", ListChecks)}
            <SidebarMenuItem>
              <SidebarMenuButton
                render={
                  <a
                    href="#/processes"
                    onClick={() => {
                      close();
                      startTour();
                    }}
                  />
                }
              >
                <Sparkles aria-hidden="true" />
                <span>Take the tour</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </nav>
      </SidebarFooter>
    </Sidebar>
  );
}
