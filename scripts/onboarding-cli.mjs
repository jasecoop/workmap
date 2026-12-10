// The onboarding tools from the command line, for harnesses that haven't
// loaded the MCP server (no restart needed). Same tools and rules as
// scripts/onboarding-mcp.mjs, working on the company folder directly, so the
// app doesn't have to be running.
//
//   node --experimental-strip-types scripts/onboarding-cli.mjs <folder> <tool> ['<json>' | @file.json]
//
// <folder> is the business folder's path (see onboarding-folder.mjs).
//
// Tools: get_onboarding_context, save_business_brief, start_business_mapping,
// read_company_definition, submit_business_mapper_draft, publish_business_map,
// get_authoring_guide, save_company_files. Prints JSON; exits 1 with the
// error message on failure.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { localMapper } from "./mapper-local.mjs";
import { readBrain } from "./compile-brain.mjs";
import { onboardingMcpServer } from "./onboarding-mcp.mjs";
import { publicOrigin, resolveFolder } from "./onboarding-folder.mjs";

// The Mapping session for one company folder, without HTTP.
export function directStation(root, company) {
  const call = async (operation, body) => {
    try {
      return localMapper(root, company, operation, body);
    } catch (e) {
      throw Object.assign(Error(e.message), { status: e.status });
    }
  };
  return {
    company,
    session: () => call("get"),
    packet: () => call("packet"),
    save: (revision, input) => call("save", { revision, input }),
    start: (revision) => call("start", { revision }),
    draft: (revision, run, draft) => call("draft", { revision, run, draft }),
    publish: (revision) => call("publish", { revision, reviewed: true }),
    tools: async () => ({ tools: readBrain(root).tools }),
  };
}

export async function runTool(root, company, tool, args = {}, origin = publicOrigin) {
  const { handlers } = onboardingMcpServer(directStation(root, company), origin, root);
  const handler = handlers[tool];
  if (!handler) throw Error(`Unknown tool ${tool}. Tools: ${Object.keys(handlers).join(", ")}.`);
  return handler(args);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [folder, tool, raw] = process.argv.slice(2);
  try {
    if (!folder || !tool)
      throw Error("Usage: onboarding-cli.mjs <folder> <tool> ['<json>' | @file.json]");
    const text = raw?.startsWith("@") ? readFileSync(raw.slice(1), "utf8") : raw;
    const args = text ? JSON.parse(text) : {};
    const { root, id } = await resolveFolder(folder);
    const result = await runTool(root, id, tool, args);
    console.log(typeof result === "string" ? result : JSON.stringify(result, null, 2));
  } catch (e) {
    console.error(e.message || String(e));
    process.exitCode = 1;
  }
}
