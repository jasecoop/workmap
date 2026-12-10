import { companyId, snapshotUrl } from "@/lib/brain";
import {
  localApps,
  type CatalogueApp,
  type ToolRecord,
  type ToolsApi,
  type ToolsData,
} from "./onboarding-tools";
import type { MapperApi, MapperSession } from "./onboarding-brief";
import type { Profile } from "./onboarding-model";

export type { CatalogueApp, ToolsData };

export async function json<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(
    url,
    body === undefined
      ? undefined
      : {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error(
      "Workmap’s service isn’t running. Restart it and try again.",
    );
  const value = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(value.error ?? "Something went wrong. Try again."),
      { status: response.status },
    );
  return value;
}
export const mapperUrl = (operation: string) =>
  `/api/business-mapper?company=${encodeURIComponent(companyId)}&operation=${operation}`;
type Snapshot = { revision: string; tools: ToolRecord[] };
const snapshot = () => json<Snapshot>(snapshotUrl());
// Tools are plain files in the folder: listed from the compiled snapshot and
// saved as new tool records through the local file API.
export const toolsApi: ToolsApi = {
  list: async (): Promise<ToolsData> => ({ tools: (await snapshot()).tools }),
  save: async (tool: ToolRecord) =>
    json("/api/brain/save", {
      company: companyId,
      revision: (await snapshot()).revision,
      mode: "create",
      kind: "tool",
      id: tool.id,
      fields: {
        title: tool.title,
        summary: tool.summary,
        url: tool.url ?? "",
        resource_type: tool.resourceType ?? "tool",
      },
      processes: [],
    }),
};
// The built-in app list; Workmap makes no app connections.
export const searchCatalogue = async (term: string) => localApps(term);

// The onboarding profile Claude Code writes. This page may only add the
// email and hand over (status in-workmap or ready-to-build).
export const profileUrl = () =>
  `/api/onboarding-profile?company=${encodeURIComponent(companyId)}`;
export const profileApi = {
  // An empty object means there is no profile yet.
  get: async (): Promise<Profile | null> => {
    const profile = await json<Profile>(profileUrl());
    return profile && Object.keys(profile).length ? profile : null;
  },
  save: (
    patch:
      | { email: string }
      | { status: "in-workmap" | "checking-records" | "ready-to-build" }
      | { map: NonNullable<Profile["map"]> },
  ) => json<Profile>(profileUrl(), patch),
};
export const mapperApi: MapperApi = {
  get: () => json<MapperSession>(mapperUrl("get")),
  save: (body) => json<MapperSession>(mapperUrl("save"), body),
};
