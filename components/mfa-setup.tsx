"use client";

import { FormEvent, useState } from "react";

export function MfaSetup({ isEnabled }: { isEnabled: boolean }) {
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState(isEnabled ? "احراز هویت چندمرحله‌ای برای این حساب فعال است." : "");

  async function enroll() {
    const response = await fetch("/api/auth/mfa/enroll", { method: "POST" });
    const result = await response.json() as { secret?: string; error?: string };
    if (!response.ok || !result.secret) return setMessage(result.error || "امکان آغاز تنظیم MFA نیست.");
    setSecret(result.secret);
    setMessage("کلید را در برنامهٔ TOTP وارد کن، سپس کد شش‌رقمی را تأیید کن.");
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code");
    const response = await fetch("/api/auth/mfa/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret, code }) });
    const result = await response.json() as { error?: string };
    setMessage(response.ok ? "MFA با موفقیت فعال شد." : result.error || "کد درست نیست.");
  }

  if (isEnabled) return <p className="status-message">{message}</p>;
  return <div className="mfa-card"><button className="primary-button" type="button" onClick={enroll}>فعال‌سازی MFA</button>{secret ? <><p className="mfa-secret">کلید TOTP: <code>{secret}</code></p><form className="inline-form" onSubmit={confirm}><label>کد شش‌رقمی<input name="code" inputMode="numeric" pattern="[0-9]{6}" required /></label><button className="secondary-button" type="submit">تأیید و فعال‌سازی</button></form></> : null}{message ? <p className="status-message" role="status">{message}</p> : null}</div>;
}
