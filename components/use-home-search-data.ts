"use client";

import { useEffect, useState } from "react";
import type { HomeService } from "@/lib/home-discovery";
import type { HomeServiceSearchData } from "@/lib/home-service-search";

export function useHomeSearchData(service: HomeService | "smart", enabled: boolean, initial?: HomeServiceSearchData) {
  const [data, setData] = useState<Partial<HomeServiceSearchData>>(initial || {});
  const [errors, setErrors] = useState<Partial<Record<HomeService, string>>>({});
  const [attempt, setAttempt] = useState(0);
  const loaded = service === "smart" ? true : Boolean(data[service]);
  useEffect(() => {
    if (!enabled || service === "smart" || loaded) return;
    const controller = new AbortController();
    setErrors(current => ({ ...current, [service]: "" }));
    const timeout = setTimeout(() => {
      controller.abort();
      setErrors(current => ({ ...current, [service]: "دریافت گزینه‌ها بیش از حد طول کشید. دوباره تلاش کنید." }));
    }, 12000);
    fetch(`/api/home/search?service=${service}`, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const result = await response.json();
        if (!response.ok || !result[service]) throw new Error(result.error || "دریافت گزینه‌های جست‌وجو انجام نشد.");
        if (!controller.signal.aborted) setData(current => ({ ...current, [service]: result[service] }));
      }).catch(reason => {
        if (!controller.signal.aborted) setErrors(current => ({ ...current,
          [service]: reason instanceof Error ? reason.message : "دریافت گزینه‌های جست‌وجو انجام نشد." }));
      }).finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [service, enabled, loaded, attempt]);
  const error = service === "smart" ? "" : errors[service] || "";
  return { data, error, pending: enabled && !loaded && !error, retry: () => setAttempt(value => value + 1) };
}
