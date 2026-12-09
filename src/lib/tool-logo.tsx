import { useState, type ReactNode } from "react";

// Composio's logo names are the app name in lower case without spaces or
// punctuation: "Google Drive" -> "googledrive", "HubSpot" -> "hubspot".
export function logoSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 64);
}

// Names already known to have no logo, so a list doesn't retry them per row.
const missing = new Set<string>();

export function ToolLogo({
  slug,
  fallback,
  size,
}: {
  slug?: string;
  fallback: ReactNode;
  size: number;
}) {
  const [, rerender] = useState(0);
  if (!slug || missing.has(slug)) return <>{fallback}</>;
  return (
    <img
      src={`/api/tool-logo?slug=${encodeURIComponent(slug)}`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      style={{ objectFit: "contain" }}
      onError={() => {
        missing.add(slug);
        rerender((n) => n + 1);
      }}
    />
  );
}
