"use client";

import { useEffect, useState } from "react";
import { gaPreferenceKey } from "@/lib/google-analytics";

export function AnalyticsPreference() {
  const [disabled, setDisabled] = useState<boolean | null>(null);
  useEffect(() => {
    try { setDisabled(localStorage.getItem(gaPreferenceKey) === "yes"); } catch { /* Storage may be blocked. */ }
  }, []);
  function toggle() {
    try {
      localStorage.setItem(gaPreferenceKey, disabled ? "no" : "yes");
      window.location.reload();
    } catch { setDisabled(null); }
  }
  return <div><button type="button" onClick={toggle} disabled={disabled === null}>{disabled ? "فعال‌کردن آمار بازدید گوگل" : "غیرفعال‌کردن آمار بازدید گوگل"}</button><p>{disabled === null ? "تنظیم آمارگیری به دسترسی حافظهٔ مرورگر نیاز دارد." : disabled ? "آمارگیری گوگل در این مرورگر غیرفعال است." : "می‌توانید آمارگیری گوگل را در این مرورگر غیرفعال کنید."}</p></div>;
}
