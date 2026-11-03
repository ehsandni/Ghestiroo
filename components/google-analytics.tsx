"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { analyticsContact, analyticsHost, analyticsInteraction, analyticsPage, analyticsReferrer, gaMeasurementId, gaPreferenceKey } from "@/lib/google-analytics";

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
} & Record<`ga-disable-${string}`, boolean>;

export function GoogleAnalytics() {
  const pathname = usePathname();
  const [enabled, setEnabled] = useState(false);
  const started = useRef(false);
  const lastPage = useRef<string | null>(null);

  useEffect(() => {
    const target = window as unknown as AnalyticsWindow;
    const current = analyticsPage(window.location.pathname);
    let optedOut = false;
    try { optedOut = localStorage.getItem(gaPreferenceKey) === "yes"; } catch { optedOut = true; }
    const privacyPreference = navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
    const allowed = analyticsHost(window.location.hostname) && !!current && !optedOut && !privacyPreference;
    target[`ga-disable-${gaMeasurementId}`] = !allowed;
    setEnabled(allowed);
    if (!allowed || !current) { lastPage.current = null; return; }

    target.dataLayer ??= [];
    // Google expects Arguments objects in dataLayer, not an array of arguments.
    target.gtag ??= function () { target.dataLayer!.push(arguments); };
    const pageLocation = `https://ghestiroo.ir${current.path}`;
    const pageReferrer = analyticsReferrer(document.referrer);
    // Set safe defaults before config can emit session/engagement events.
    target.gtag("set", { page_location: pageLocation, page_referrer: pageReferrer, page_title: current.section });
    if (!started.current) {
      target.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
      target.gtag("js", new Date());
      target.gtag("config", gaMeasurementId, {
        send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
      });
      started.current = true;
    }
    if (lastPage.current !== current.path) {
      target.gtag("event", "page_view", { send_to: gaMeasurementId, page_location: pageLocation, page_referrer: pageReferrer, page_title: current.section, content_group: current.section });
      lastPage.current = current.path;
    }

    const send = (event: string, params: Record<string, string>) => {
      const page = analyticsPage(window.location.pathname);
      if (!page || target[`ga-disable-${gaMeasurementId}`]) return;
      target.gtag?.("event", event, { send_to: gaMeasurementId, ...params, page_location: `https://ghestiroo.ir${page.path}`, page_title: page.section, page_referrer: pageReferrer });
    };
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      const method = anchor && analyticsContact(anchor.getAttribute("href") || "");
      if (method) send("contact_click", { method });
    };
    const onInteraction = (event: Event) => {
      const value = analyticsInteraction((event as CustomEvent<unknown>).detail);
      if (value) send(value.event, value.params);
    };
    document.addEventListener("click", onClick);
    window.addEventListener("ghestiroo:analytics", onInteraction);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("ghestiroo:analytics", onInteraction);
    };
  }, [pathname]);

  return enabled ? <Script id="ghestiroo-ga4" src={`https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}`} strategy="afterInteractive" /> : null;
}
