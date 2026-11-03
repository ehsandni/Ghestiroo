"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { presenceSection, presenceVersion, presenceNavigationId } from "../lib/site-presence";

export function SitePresenceHeartbeat() {
  const path = usePathname();
  const section = presenceSection(path);
  useEffect(() => {
    if (!section) return;
    let browser: string;
    try {
      browser = localStorage.getItem("ghestiroo-presence-browser") || "";
      if (!/^[a-f0-9]{64}$/.test(browser)) {
        browser = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,"0")).join("");
        localStorage.setItem("ghestiroo-presence-browser",browser);
      }
    } catch { return; }
    const pageViewId = presenceNavigationId();
    if (!pageViewId) return;
    const send = () => { if (document.visibilityState === "visible") void fetch("/admin/integration/presence/heartbeat", { method:"POST", headers:{"content-type":"application/json"},body:JSON.stringify({browser,section,mapVersion:presenceVersion,pageViewId}),cache:"no-store",credentials:"omit" }).catch(()=>{}); };
    send(); const timer=setInterval(send,25000);
    document.addEventListener("visibilitychange",send);
    return () => { clearInterval(timer);document.removeEventListener("visibilitychange",send); };
  },[path,section]);
  return null;
}
