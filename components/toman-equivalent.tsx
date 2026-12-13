"use client";
import { useEffect, useState } from "react";

type Rates = { rates: Record<string, number>; updated_at: string };
let current: Promise<Rates> | null = null;
let fetchedAt = 0;
function load() {
  if (!current || Date.now() - fetchedAt > 60_000) {
    fetchedAt = Date.now();
    current = fetch("/api/exchange-rates", { cache: "no-store" }).then(async r => {
      if (!r.ok) throw new Error("rates unavailable");
      return await r.json() as Rates;
    }).catch(() => { current = null; return { rates: {}, updated_at: "" }; });
  }
  return current;
}
export function TomanEquivalent({ amount, currency, rate }: { amount: number; currency: string; rate?: number }) {
  const [data, setData] = useState<Rates | null>(null);
  useEffect(() => { let active = true; if (currency !== "IRT" && !rate) void load().then(value => { if (active) setData(value); }); return () => { active = false; }; }, [currency, rate]);
  if (currency === "IRT") return null;
  const value = rate || data?.rates[currency];
  const toman = value ? Math.round(amount * value) : null;
  return <small style={{ display: "block", fontSize: 11, fontWeight: 500, color: "#647084", lineHeight: 1.9 }} title={data?.updated_at ? `نرخ مجموعه؛ به‌روزرسانی ${new Date(data.updated_at).toLocaleString("fa-IR")}` : undefined}>
    {toman !== null && Number.isSafeInteger(toman) ? `حدود ${toman.toLocaleString("fa-IR")} تومان` : data ? "نرخ تومانی هنوز اعلام نشده" : "دریافت معادل تومان…"}
  </small>;
}

export function useTomanRate(currency: string) {
  const [rates, setRates] = useState<Record<string, number>>({});
  useEffect(() => { let active = true; if (currency !== "IRT") void load().then(value => { if (active) setRates(value.rates); }); return () => { active = false; }; }, [currency]);
  return currency === "IRT" ? 1 : rates[currency] || null;
}
