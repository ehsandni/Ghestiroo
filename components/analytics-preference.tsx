"use client";

import { useEffect, useState } from "react";
import { gaPreferenceKey } from "@/lib/google-analytics";
import styles from "@/app/privacy/privacy.module.css";

type Preference = "loading" | "enabled" | "disabled" | "browser" | "storage";

export function AnalyticsPreference() {
  const [state, setState] = useState<Preference>("loading");
  const [saveError, setSaveError] = useState(false);
  useEffect(() => {
    if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) {
      setState("browser");
      return;
    }
    try { setState(localStorage.getItem(gaPreferenceKey) === "yes" ? "disabled" : "enabled"); }
    catch { setState("storage"); }
  }, []);
  function toggle() {
    try {
      localStorage.setItem(gaPreferenceKey, state === "enabled" ? "yes" : "no");
      window.location.reload();
    } catch { setSaveError(true); }
  }
  const status = {
    loading: "در حال خواندن تنظیمات…",
    enabled: "آمارگیری در این مرورگر روشن است.",
    disabled: "آمارگیری در این مرورگر خاموش است.",
    browser: "آمارگیری به انتخاب مرورگر شما خاموش است.",
    storage: "حافظهٔ مرورگر در دسترس نیست و آمارگیری خاموش است.",
  };
  return <div className={styles.setting}>
    <strong role="status">{status[state]}</strong>
    {(state === "enabled" || state === "disabled") && <button type="button" onClick={toggle}>
      {state === "enabled" ? "غیرفعال‌کردن آمار بازدید گوگل" : "فعال‌کردن آمار بازدید گوگل"}
    </button>}
    {saveError && <span role="alert">تنظیم ذخیره نشد. دسترسی به حافظهٔ مرورگر را بررسی کنید.</span>}
  </div>;
}
