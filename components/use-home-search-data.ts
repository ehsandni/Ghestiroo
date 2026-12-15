"use client";

import { useCallback, useEffect, useState } from "react";
import type { HomeService } from "@/lib/home-discovery";
import type { HomeServiceSearchData } from "@/lib/home-service-search";

export function useHomeSearchData(service: HomeService | "smart", enabled: boolean, initial?: HomeServiceSearchData) {
  const [data, setData] = useState<Partial<HomeServiceSearchData>>(initial || {});
  const [errors, setErrors] = useState<Partial<Record<HomeService, string>>>({});
  const [attempt, setAttempt] = useState(0);
  const refreshStay = useCallback((options: Partial<Pick<HomeServiceSearchData, "tour" | "hotel">>) => {
    setData(previous => ({ ...previous, ...options }));
  }, []);
  const loaded = service === "smart" ? true : Boolean(data[service]);
  useEffect(() => {
    if (!enabled || service === "smart" || loaded) return;
    const mobile = window.matchMedia("(max-width: 639px)").matches;
    let active = true;
    let current: AbortController | undefined;
    setErrors(current => ({ ...current, [service]: "" }));
    const load = async () => {
      // Retry the public catalog once on mobile. Switching tabs cancels both the read and its retry.
      for (let pass = 0; active; pass++) {
        const controller = new AbortController();
        current = controller;
        const timeout = setTimeout(() => controller.abort(), 12000);
        let response: Response | undefined;
        try {
          response = await fetch(`/api/home/search?service=${service}`, { cache: "no-store", signal: controller.signal });
          const result = await response.json();
          if (!active) return;
          if (!response.ok || !result[service]) throw new Error(result.error || "دریافت گزینه‌های جست‌وجو انجام نشد.");
          setData(previous => previous[service] ? previous : { ...previous, [service]: result[service] });
          return;
        } catch (reason) {
          if (!active) return;
          const timedOut = controller.signal.aborted;
          if (mobile && !pass && (timedOut || !response || response.status >= 500)) continue;
          const message = timedOut ? "دریافت گزینه‌ها بیش از حد طول کشید. دوباره تلاش کنید."
            : reason instanceof Error && !mobile ? reason.message : "دریافت گزینه‌های جست‌وجو انجام نشد. دوباره تلاش کنید.";
          setErrors(previous => ({ ...previous, [service]: message }));
          return;
        } finally {
          clearTimeout(timeout);
        }
      }
    };
    void load();
    return () => { active = false; current?.abort(); };
  }, [service, enabled, loaded, attempt]);
  const error = service === "smart" || loaded ? "" : errors[service] || "";
  return { data, refreshStay, error, pending: enabled && !loaded && !error, retry: () => setAttempt(value => value + 1) };
}
