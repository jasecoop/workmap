import { FileText, Map as MapIcon } from "lucide-react";

// Map and Details are two views of one process. The switch leads the row
// under the title on both, so moving between them keeps the page in place.
export function ViewSwitch({
  processId,
  view,
}: {
  processId: string;
  view: "map" | "details";
}) {
  const views = [
    {
      id: "map",
      label: "Map",
      icon: MapIcon,
      href: `#/processes/${processId}`,
    },
    {
      id: "details",
      label: "Details",
      icon: FileText,
      href: `#/processes/${processId}/edit`,
    },
  ] as const;
  return (
    <div className="process-view-field">
      <span id="process-view-label">View</span>
      <nav className="process-view-switch" aria-labelledby="process-view-label">
        {views.map(({ id, label, icon: Icon, href }) => (
          <a
            key={id}
            href={href}
            aria-current={view === id ? "page" : undefined}
          >
            <Icon aria-hidden="true" />
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}
