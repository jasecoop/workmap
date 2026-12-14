import { FileText, Map as MapIcon } from "lucide-react";

// Map and Details are two views of one process. The switch sits at the top
// centre of the map; Details slides up over the map, so the map stays put.
// The link keeps the map's place (the sub-process it shows), so going back
// to Map opens it where it was.
export function ViewSwitch({
  processId,
  view,
}: {
  processId: string;
  view: "map" | "details";
}) {
  const views = [
    { id: "map", label: "Map", icon: MapIcon, path: `/processes/${processId}` },
    {
      id: "details",
      label: "Details",
      icon: FileText,
      path: `/processes/${processId}/edit`,
    },
  ] as const;
  const query = () => {
    const params = new URLSearchParams(
      window.location.hash.split("?")[1] ?? "",
    );
    params.delete("step");
    const next = params.toString();
    return next ? `?${next}` : "";
  };
  return (
    <nav className="process-view-switch" aria-label="View">
      {views.map(({ id, label, icon: Icon, path }) => (
        <a
          key={id}
          href={`#${path}`}
          aria-current={view === id ? "page" : undefined}
          onClick={(event) => {
            event.preventDefault();
            if (view !== id) window.location.hash = path + query();
          }}
        >
          <Icon aria-hidden="true" />
          {label}
        </a>
      ))}
    </nav>
  );
}
