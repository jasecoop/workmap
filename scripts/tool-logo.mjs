// Official app logos from Composio's public logo service. Composio answers an
// unknown name with its own placeholder (marked x-logo-fallback), so pass that
// on as 404 and let the page show its own mark instead.
const origin = "https://logos.composio.dev/api/";
const valid = /^[a-z0-9_-]{1,64}$/;

export async function toolLogo(request, fetcher = fetch) {
  const slug = new URL(request.url).searchParams.get("slug") ?? "";
  if (request.method !== "GET" || !valid.test(slug))
    return new Response(null, { status: 400 });
  const missing = () =>
    new Response(null, {
      status: 404,
      headers: { "cache-control": "public, max-age=86400" },
    });
  let upstream;
  try {
    upstream = await fetcher(origin + slug, { redirect: "manual" });
  } catch {
    return new Response(null, { status: 502 });
  }
  const type = upstream.headers.get("content-type") ?? "";
  if (
    !upstream.ok ||
    upstream.headers.get("x-logo-fallback") ||
    !/^image\/(svg\+xml|png|jpeg|webp)\b/.test(type)
  )
    return missing();
  const body = await upstream.arrayBuffer();
  if (body.byteLength > 512_000) return missing();
  return new Response(body, {
    headers: {
      "content-type": type,
      "cache-control": "public, max-age=604800",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'",
      "x-content-type-options": "nosniff",
    },
  });
}

// Node middleware for the local Vite server.
export async function toolLogoMiddleware(req, res, next) {
  if (!req.url?.startsWith("/api/tool-logo")) return next();
  const response = await toolLogo(
    new Request(new URL(req.url, "http://localhost"), { method: req.method }),
  );
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}
