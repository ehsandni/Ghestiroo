"use client";

import { useEffect, useOptimistic } from "react";

export function NavigationFeedback() {
  // React clears the optimistic state on commit, interruption or failure.
  const [pending, setPending] = useOptimistic(false);
  useEffect(() => {
    const begin = () => setPending(true);
    window.addEventListener("ghestiroo:navigating", begin);
    return () => window.removeEventListener("ghestiroo:navigating", begin);
  }, [setPending]);

  return <div role="status" className="route-feedback" aria-atomic="true">
    {pending && <span>در حال باز کردن صفحه…</span>}
  </div>;
}
