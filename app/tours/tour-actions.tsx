"use client";

import { useState } from "react";
import { TourSymbol } from "./tour-symbol";
import s from "./phone-tour.module.css";

export function TourActions({ title }: { title: string }) {
  const [message,setMessage] = useState("");
  const [link,setLink] = useState("");
  const [busy,setBusy] = useState(false);
  async function share() {
    setLink("");
    setMessage("");
    const url = new URL(location.pathname, location.origin);
    const params = new URLSearchParams(location.search);
    for (const key of ["departure","date"]) {
      const value = params.get(key);
      if (value) url.searchParams.set(key,value);
    }
    try {
      if (navigator.share) return await navigator.share({ title, url:url.href });
      await navigator.clipboard.writeText(url.href);
      setMessage("پیوند تور کپی شد.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setLink(url.href);
      setMessage("برای کپی، پیوند را انتخاب کنید.");
    }
  }
  async function download() {
    setBusy(true);
    setMessage("");
    try {
      const { saveProgram } = await import("./tour-program");
      const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-program]"));
      const lines = sections.flatMap(section => Array.from(
        section.querySelectorAll<HTMLElement>("h2,h3,p,ul li,ol li > div,ol li dl > div,[data-leg]"),
        node=>node.innerText.trim().replace(/\n+/g,"  ")
      ));
      await saveProgram(title, lines);
    } catch {
      setMessage("دریافت برنامه انجام نشد. دوباره تلاش کنید.");
    } finally { setBusy(false); }
  }
  return <div className={s.actions}>
    <button type="button" aria-busy={busy} disabled={busy} onClick={download}><TourSymbol name="download"/>{busy?"در حال آماده‌سازی…":"دریافت برنامه تور (PDF)"}</button>
    <button type="button" onClick={share}><TourSymbol name="share"/>اشتراک‌گذاری تور</button>
    <span role="status">{message}</span>
    {link && <input readOnly dir="ltr" value={link} aria-label="پیوند تور" onFocus={e=>e.target.select()}/>}
  </div>;
}
