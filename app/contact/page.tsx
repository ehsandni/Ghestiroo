"use client";

import { useState } from "react";
import { appConfig } from "@/lib/config";

export default function ContactPage() {
  const [notice, setNotice] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(appConfig.supportPhoneE164);
      setNotice("شماره تماس کپی شد.");
    } catch {
      setNotice("مرورگر اجازهٔ کپی نداد؛ شماره را دستی کپی کنید.");
    }
  }
  return <section className="page-section"><div className="container two-column"><div className="page-heading"><span className="eyebrow">تماس با ما</span><h1>کنارت هستیم تا انتخابت روشن باشد</h1><p>برای راهنمایی درباره تورها، پرداخت اقساطی یا پیگیری درخواست با پشتیبانی قسطی روو تماس بگیر.</p></div><aside className="contact-card"><span>شماره پشتیبانی — نمونه پروتوتایپ</span><button type="button" onClick={copy}>{appConfig.supportPhoneDisplay}</button><p>با انتخاب شماره، ابتدا در کلیپ‌بورد کپی می‌شود.</p><small>شنبه تا پنج‌شنبه، ۹ تا ۱۸</small>{notice ? <strong role="status">{notice}</strong> : null}</aside></div></section>;
}
