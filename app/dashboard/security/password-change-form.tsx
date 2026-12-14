"use client";

import { type FormEvent, useRef, useState } from "react";
import styles from "./security.module.css";

type PasswordField = "currentPassword" | "password" | "confirmPassword";

export function PasswordChangeForm({ userId }: { userId: string }) {
  const [isPending, setIsPending] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<PasswordField>();
  const inFlight = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const password = String(data.get("password") ?? "");
    const confirmPassword = String(data.get("confirmPassword") ?? "");
    setError("");
    setErrorField(undefined);

    if (password !== confirmPassword || password === currentPassword) {
      const field = password !== confirmPassword ? "confirmPassword" : "password";
      setErrorField(field);
      setError(field === "confirmPassword" ? "تکرار رمز عبور یکسان نیست." : "رمز عبور جدید باید با رمز فعلی متفاوت باشد.");
      const input = form.elements.namedItem(field);
      if (input instanceof HTMLInputElement) input.focus();
      return;
    }

    inFlight.current = true;
    setIsPending(true);
    try {
      const response = await fetch("/api/auth/password/change", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword, password, confirmPassword, expectedUserId: userId }),
        signal: AbortSignal.timeout(20000)
      });
      if (response.status === 401) {
        form.reset();
        window.dispatchEvent(new Event("ghestiroo:auth-change"));
        window.location.replace("/login");
        return;
      }
      const result = await response.json() as { ok?: boolean; error?: string; field?: string };
      if (!response.ok || result.ok !== true) {
        setError(result.error || "تغییر رمز انجام نشد. دوباره تلاش کنید.");
        if (result.field === "currentPassword" || result.field === "password" || result.field === "confirmPassword") {
          setErrorField(result.field);
        }
        inFlight.current = false;
        setIsPending(false);
        return;
      }
      form.reset();
      window.dispatchEvent(new Event("ghestiroo:auth-change"));
      // A full navigation also clears the private page's in-memory router cache.
      window.location.replace("/login");
    } catch {
      setError("پاسخ دریافت نشد. اتصال را بررسی کنید؛ اگر رمز تغییر کرده است، با رمز جدید وارد شوید.");
      inFlight.current = false;
      setIsPending(false);
    }
  }

  const fields: { name: PasswordField; label: string; autoComplete: string }[] = [
    { name: "currentPassword", label: "رمز عبور فعلی", autoComplete: "current-password" },
    { name: "password", label: "رمز عبور جدید", autoComplete: "new-password" },
    { name: "confirmPassword", label: "تکرار رمز عبور جدید", autoComplete: "new-password" }
  ];

  return (
    <form className={styles.card} onSubmit={submit} aria-labelledby="password-change-title" aria-busy={isPending}>
      <h2 id="password-change-title">تغییر رمز عبور</h2>
      <p id="password-requirements" className={styles.description}>رمز جدید باید حداقل ۸ کاراکتر و شامل یک حرف و یک عدد انگلیسی باشد.</p>
      <fieldset className={styles.fields} disabled={isPending}>
        <legend className={styles.visuallyHidden}>رمز فعلی و رمز جدید</legend>
        {fields.map(({ name, label, autoComplete }) => (
          <div className={styles.field} key={name}>
            <label htmlFor={`security-${name}`}>{label}</label>
            <input
              id={`security-${name}`} name={name} type={showPasswords ? "text" : "password"}
              autoComplete={autoComplete} dir="ltr" required maxLength={128}
              minLength={name === "currentPassword" ? 1 : 8}
              aria-invalid={errorField === name || undefined}
              aria-describedby={[name !== "currentPassword" ? "password-requirements" : "", errorField === name ? "password-change-error" : ""].filter(Boolean).join(" ") || undefined}
            />
          </div>
        ))}
        <label className={styles.reveal}>
          <input type="checkbox" checked={showPasswords} onChange={(event) => setShowPasswords(event.target.checked)} />
          <span>نمایش رمزها</span>
        </label>
      </fieldset>
      <p id="password-logout-notice" className={styles.notice}>پس از تغییر رمز، از حساب در همهٔ دستگاه‌ها خارج می‌شوید و برای ورود دوباره به صفحهٔ ورود می‌روید.</p>
      {error && <p id="password-change-error" className={styles.error} role="alert">{error}</p>}
      <button className={styles.submit} type="submit" aria-busy={isPending} disabled={isPending} aria-describedby="password-logout-notice">
        {isPending ? "در حال تغییر رمز و خروج…" : "تغییر رمز و خروج"}
      </button>
    </form>
  );
}
