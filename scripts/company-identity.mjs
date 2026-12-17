// Rename a registered company: change the `title` in its config.md (or
// company.md in an unmigrated workspace) and nothing else. The company ID and
// registry path never change. See docs/workspace-configuration.md.
import { companyRoot } from "./companies.mjs";
import { IdentityError, renameCompany } from "./workspace-identity.mjs";

export { IdentityError, renameCompany, validTitle } from "./workspace-identity.mjs";

export function companyIdentityMiddleware(
  req,
  res,
  next,
  resolveRoot = companyRoot,
) {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/api/company-identity") return next();
  const send = (status, data) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(data));
  };
  const host = req.headers.host ?? "";
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))
    return send(403, { error: "Local workspace access only." });
  if (req.method !== "POST")
    return send(405, { error: "Unsupported request." });
  if (
    req.headers.origin !== "http://" + host ||
    req.headers["content-type"]?.split(";")[0] !== "application/json" ||
    req.headers["sec-fetch-site"] === "cross-site"
  )
    return send(403, { error: "Same-origin JSON requests required." });
  let bytes = 0;
  const chunks = [];
  req.on("data", (chunk) => {
    bytes += chunk.length;
    if (bytes <= 10_000) chunks.push(chunk);
  });
  req.on("end", () => {
    if (bytes > 10_000) return send(413, { error: "Request too large." });
    try {
      const company = url.searchParams.get("company");
      let root;
      try {
        root = resolveRoot(company);
      } catch {
        throw new IdentityError("Choose a registered company.", 404);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      send(200, renameCompany(root, company, body.title));
    } catch (e) {
      send(e instanceof IdentityError ? e.status : 400, {
        error:
          e instanceof IdentityError ? e.message : "The request was invalid.",
      });
    }
  });
}
