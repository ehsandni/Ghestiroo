"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [needsMfa, setNeedsMfa] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    const formData = new FormData(event.currentTarget);
    const payload = Object.fromEntries(formData.entries());
    const response = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json() as { error?: string; mfaRequired?: boolean };
    setLoading(false);
    if (!response.ok) {
      if (result.mfaRequired) setNeedsMfa(true);
      setMessage(result.error || "عملیات انجام نشد.");
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  const login = mode === "login";
  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      {!login ? <label>نام و نام خانوادگی<input name="name" autoComplete="name" required minLength={2} /></label> : null}
      <label>ایمیل<input name="email" type="email" autoComplete="email" required /></label>
      <label>رمز عبور<input name="password" type="password" autoComplete={login ? "current-password" : "new-password"} required minLength={10} /></label>
      {needsMfa ? <label>کد شش‌رقمی MFA<input name="code" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required /></label> : null}
      {message ? <p className="form-message" role="alert">{message}</p> : null}
      <button className="primary-button" type="submit" disabled={loading}>{loading ? "لطفاً صبر کنید…" : login ? "ورود به حساب" : "ساخت حساب"}</button>
      <p className="auth-switch">
        {login ? "حساب نداری؟ " : "حساب داری؟ "}
        <Link href={login ? "/register" : "/login"}>{login ? "ثبت‌نام کن" : "وارد شو"}</Link>
      </p>
    </form>
  );
}
