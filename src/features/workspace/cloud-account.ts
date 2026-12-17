import { useEffect, useState } from "react";
import type { ShareConnect } from "../../../scripts/cloud-share.mjs";

// Talking to Workmap Cloud from the local app (scripts/cloud-share.mjs):
// sharing a Workmap (#49) and moving a workspace (#45).

export async function shareCall<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/share${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Something went wrong.");
  return data as T;
}

/** Sign in with a device code: open the approval page, then wait for it. */
export function useCloudSignIn(onSignedIn: () => void, onError: (message: string) => void) {
  const [connecting, setConnecting] = useState<ShareConnect | null>(null);
  useEffect(() => {
    if (!connecting) return;
    const timer = window.setInterval(() => {
      shareCall<{ pending?: boolean }>("/connect/poll", { attempt: connecting.attempt })
        .then((r) => {
          if (r.pending) return;
          setConnecting(null);
          onSignedIn();
        })
        .catch((e: Error) => {
          setConnecting(null);
          onError(e.message);
        });
    }, Math.max(connecting.interval, 2) * 1000);
    return () => window.clearInterval(timer);
  }, [connecting, onSignedIn, onError]);
  const start = () =>
    shareCall<ShareConnect>("/connect", {}).then((started) => {
      setConnecting(started);
      window.open(started.verifyUrl, "_blank", "noopener");
    });
  return { connecting, start };
}
