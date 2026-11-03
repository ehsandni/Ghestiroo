"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { initializeYektanet, trackPrimaryPhoneClick } from "@/lib/yektanet";

export function YektanetTracking() {
  const pathname = usePathname();
  useEffect(() => {
    try { initializeYektanet(); } catch { /* Tracking must not affect the page. */ }
  }, [pathname]);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      // A real click is the conversion, even when the browser prevents opening
      // an external dialer. Capture also avoids unrelated bubble handlers
      // swallowing the telephone click before this listener sees it.
      if (event.button !== 0) return;
      const target = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="tel:"]') : null;
      if (target) trackPrimaryPhoneClick(target.getAttribute("href") || "");
    }
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);
  return null;
}
