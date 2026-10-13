"use client";

import { useEffect } from "react";
import type { TravelView } from "@/lib/travel-view";

/** Best effort: a history failure must never interrupt browsing or a booking action. */
export async function recordTravelView(view: TravelView): Promise<void> {
  try {
    await fetch("/api/activity/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      keepalive: true,
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify(view),
    });
  } catch { /* An optional browsing event has no effect on the travel workflow. */ }
}

/** Runs after a visible page/dialog mounts, never during server rendering or Link prefetch. */
export function TravelViewTracker({ kind, itemId, transport, origin, destination, scope }: TravelView) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sent = false;
    const onVisibility = () => {
      if (timer !== undefined) clearTimeout(timer);
      if (document.visibilityState !== "visible" || sent) return;
      // Cleanup cancels React StrictMode's rehearsal and views closed immediately.
      timer = setTimeout(() => {
        sent = true;
        void recordTravelView({ kind, itemId, transport, origin, destination, scope });
      }, 250);
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [kind, itemId, transport, origin, destination, scope]);
  return null;
}
