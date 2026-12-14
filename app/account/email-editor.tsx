"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { changeAccountEmail } from "./email-actions";
import { emailChangeSchema } from "./email-model";
import styles from "./account-profile.module.css";

export function EmailEditor({ user, disabled, hasUnsavedProfile, onSignedOut, onPendingChange }: {
  user: { id: string; email: string }; disabled: boolean; hasUnsavedProfile: boolean; onSignedOut: () => void; onPendingChange: (pending: boolean) => void;
}) {
  const [email, setEmail] = useState(user.email);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Partial<Record<"email" | "currentPassword", string>>>({});
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const [signedOut, setSignedOut] = useState(false);
  const navigating = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const dirty = email.trim().toLowerCase() !== user.email.toLowerCase();
  useEffect(() => {
    if (!dirty || signedOut) return;
    function beforeUnload(event: BeforeUnloadEvent) { if (!navigating.current) event.preventDefault(); }
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty, signedOut]);
  function focusError(field: "email" | "currentPassword") { requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus()); }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!dirty || pending || disabled || hasUnsavedProfile) return;
    const parsed = emailChangeSchema.safeParse({ email, currentPassword: password });
    if (!parsed.success) {
      const messages = parsed.error.flatten().fieldErrors;
      setErrors({ email: messages.email?.[0], currentPassword: messages.currentPassword?.[0] });
      focusError(messages.email ? "email" : "currentPassword");
      return;
    }
    setErrors({}); setNotice("");
    onPendingChange(true);
    startTransition(async () => {
      try {
        const input = new FormData();
        input.set("email", parsed.data.email); input.set("currentPassword", password);
        const result = await changeAccountEmail(input, user.id);
        setPassword("");
        if (result.status === "signed_out" || result.status === "unauthenticated") {
          navigating.current = true;
          setSignedOut(true);
          setEmail("");
          onSignedOut();
          window.dispatchEvent(new Event("ghestiroo:auth-change"));
          window.location.replace("/login?next=%2Faccount");
        } else if (result.status === "invalid") {
          setErrors(result.errors); focusError(result.errors.email ? "email" : "currentPassword");
        } else if (result.status === "error") setNotice(result.message);
        else { setEmail(user.email); setNotice("ایمیل شما تغییری نکرده است."); }
      } catch { setPassword(""); setNotice("ارتباط برقرار نشد. دوباره تلاش کنید."); }
      finally { onPendingChange(false); }
    });
  }
  return <form ref={form} onSubmit={submit} className={styles.emailCard} aria-label="تغییر ایمیل حساب" aria-busy={pending} noValidate>
    <div className={styles.emailHeading}><span className={styles.emailSymbol} aria-hidden="true">@</span><div><h3>ایمیل حساب</h3><p>آدرس ایمیلی که با آن وارد حساب می‌شوید.</p></div></div>
    <div className={styles.field}><label htmlFor="account-email">آدرس ایمیل</label><input id="account-email" name="email" type="email" dir="ltr" value={email} onChange={(event) => { setEmail(event.target.value); setErrors({}); setNotice(""); }} disabled={disabled || pending || signedOut} autoComplete="email" maxLength={254} spellCheck={false} aria-invalid={Boolean(errors.email)} aria-describedby={`email-change-hint${errors.email ? " account-email-error" : ""}`} /><span className={styles.fieldError} id="account-email-error">{errors.email || ""}</span></div>
    <p id="email-change-hint" className={styles.emailHint}>با ذخیرهٔ ایمیل جدید، از حساب خارج می‌شوید و باید دوباره وارد شوید.</p>
    {dirty && !signedOut ? <div className={styles.emailChangeDetails}>
      <div className={styles.field}><label htmlFor="account-email-password">رمز عبور فعلی</label><input id="account-email-password" name="currentPassword" type="password" value={password} onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, currentPassword: undefined })); }} disabled={disabled || pending} autoComplete="current-password" maxLength={128} aria-invalid={Boolean(errors.currentPassword)} aria-describedby={errors.currentPassword ? "account-email-password-error" : undefined} placeholder="برای تأیید تغییر ایمیل" /><span className={styles.fieldError} id="account-email-password-error">{errors.currentPassword || ""}</span></div>
      {hasUnsavedProfile ? <p className={styles.emailHint}>ابتدا تغییرات پروفایل را با دکمهٔ پایین فرم ذخیره کنید.</p> : null}
      <div className={styles.emailActions}><button type="submit" className={styles.saveButton} aria-busy={pending} disabled={disabled || pending || hasUnsavedProfile}>{pending ? "در حال ذخیره…" : "ذخیرهٔ ایمیل و ورود دوباره"}</button><button type="button" className={styles.cancelEmail} disabled={pending} onClick={() => { setEmail(user.email); setPassword(""); setErrors({}); setNotice(""); }}>انصراف</button></div>
    </div> : null}
    {notice ? <p role="alert" className={styles.emailNotice}>{notice}</p> : null}
  </form>;
}
