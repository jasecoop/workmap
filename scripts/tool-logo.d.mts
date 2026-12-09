import type { Connect } from "vite";
export function toolLogo(
  request: Request,
  fetcher?: typeof fetch,
): Promise<Response>;
export const toolLogoMiddleware: Connect.NextHandleFunction;
