"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function SitePresenceHeartbeat() {
  const path = usePathname();
  useEffect(() => {
    if (path.startsWith("/admin")) return;
    let browser: string;
    try {
      browser = localStorage.getItem("ghestiroo-presence-browser") || "";
      if (!/^[a-f0-9]{64}$/.test(browser)) {
        browser = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,"0")).join("");
        localStorage.setItem("ghestiroo-presence-browser",browser);
      }
    } catch { return; }
    const section = path.startsWith("/tours") ? "tours" : path.startsWith("/hotels") ? "hotels" : /^\/(flights|tickets)(\/|$)/.test(path) ? "flights" : /^\/(trains|buses)(\/|$)/.test(path) ? "trains" : path.startsWith("/cart") ? "cart" : /^\/(checkout|payment)(\/|$)/.test(path) ? "checkout" : /^\/(account|dashboard|login|register|forgot-password|reset-password)(\/|$)/.test(path) ? "account" : ["/","/home"].includes(path) ? "home" : "other";
    const send = () => { if (document.visibilityState === "visible") void fetch("/admin/integration/presence/heartbeat", { method:"POST", headers:{"content-type":"application/json"},body:JSON.stringify({browser,section}),cache:"no-store",credentials:"omit" }).catch(()=>{}); };
    send(); const timer=setInterval(send,25000);
    document.addEventListener("visibilitychange",send);
    return () => { clearInterval(timer);document.removeEventListener("visibilitychange",send); };
  },[path]);
  return null;
}
