"use client";

import Image from "next/image";
import logo from "../brand-logo-header-transparent.png";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import styles from "./auth-form.module.css";
import { trackRegistrationResult } from "@/lib/yektanet";

type Mode = "login" | "register" | "forgot" | "reset";
type ApiResult = { nameRequiredFor?: string; ok?: boolean; error?: string; challengeId?: string; expiresIn?: number; mfaRequired?: boolean };

function asciiDigits(value: string): string {
  return value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

async function post(path: string, payload: Record<string, string>): Promise<ApiResult> {
  const response = await fetch(path, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(payload), cache: "no-store"
  });
  const result = await response.json() as ApiResult;
  if (!response.ok) throw new Error(result.error || "درخواست انجام نشد. دوباره تلاش کنید.");
  if (path === "/api/auth/name" || path === "/api/auth/login" || (path === "/api/auth/otp/verify" && payload.purpose !== "reset" && !result.nameRequiredFor)) {
    window.dispatchEvent(new Event("ghestiroo:auth-change"));
  }
  return result;
}

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? <span id={id} className={styles.fieldError} role="alert">{text}</span> : null;
}

function passwordStrength(value: string): 0 | 1 | 2 | 3 {
  if (!value) return 0;
  const medium = value.length >= 8 && /\p{L}/u.test(value) && /\d/.test(value);
  if (!medium) return 1;
  return value.length >= 12 && /[^\p{L}\d]/u.test(value) ? 3 : 2;
}

export function PhoneAuthForm({ mode, returnTo, onSignedIn, initialIdentifier, agency = false, account = false, passenger = false }: { mode: Mode; returnTo: string | null; onSignedIn?: () => void; initialIdentifier?: string; agency?: boolean; account?: boolean; passenger?: boolean }) {
  const destination = returnTo || "/dashboard";
  const suffix = returnTo ? `?next=${encodeURIComponent(returnTo)}` : "";
  const router = useRouter();
  const [method, setMethod] = useState<"password" | "sms">(agency ? "password" : "sms");
  const [nameOwner, setNameOwner] = useState("");
  const [stage, setStage] = useState<"form" | "code" | "done">("form");
  const [challengeId, setChallengeId] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [codeDeadline, setCodeDeadline] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordValue, setPasswordValue] = useState("");
  const [needsMfa, setNeedsMfa] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const strength = passwordStrength(passwordValue);
  const timeLeft = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  useEffect(() => setReady(true), []);

  useEffect(() => {
    if (stage !== "code" || !codeDeadline) return;
    const update = () => setSeconds(Math.max(0, Math.ceil((codeDeadline - Date.now()) / 1000)));
    const timer = window.setInterval(update, 250);
    update();
    return () => window.clearInterval(timer);
  }, [codeDeadline, stage]);

  function beginCode(id: string, currentPhone: string, expiresIn = 120) {
    setChallengeId(id);
    setPhone(currentPhone);
    setCode("");
    setCodeDeadline(Date.now() + expiresIn * 1000);
    setSeconds(expiresIn);
    setError("");
    setStage("code");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>;
    if (values.phone) values.phone = asciiDigits(values.phone).replace(/[\s-]/g, "");
    if (values.identifier && !values.identifier.includes("@")) values.identifier = asciiDigits(values.identifier).replace(/[\s-]/g, "");
    const errors: Record<string, string> = {};
    if (mode === "register") {
      if (!values.firstName?.trim()) errors.firstName = "نام را وارد کنید.";
      if (!values.lastName?.trim()) errors.lastName = "نام خانوادگی را وارد کنید.";
      if (!/^09\d{9}$/.test(values.phone || "")) errors.phone = "شماره باید ۱۱ رقم و با ۰۹ شروع شود.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email || "")) errors.email = "ایمیل معتبر وارد کنید.";
      if (!values.password || values.password.length < 8 || !/\p{L}/u.test(values.password) || !/\d/.test(values.password)) errors.password = "حداقل ۸ کاراکتر، شامل حرف و عدد.";
      if (values.password !== values.confirmPassword) errors.confirmPassword = "تکرار رمز عبور یکسان نیست.";
      if (!values.terms) errors.terms = "پذیرش قوانین برای ساخت حساب لازم است.";
    } else if (mode === "login") {
      if (method === "password" && !values.identifier?.trim()) errors.identifier = "ایمیل یا شماره موبایل را وارد کنید.";
      if (method === "password" && !values.password) errors.password = "رمز عبور را وارد کنید.";
      if (method === "sms" && !initialIdentifier && !/^09\d{9}$/.test(values.phone || "")) errors.phone = "شماره معتبر وارد کنید.";
    } else if (mode === "forgot") {
      if (!/^09\d{9}$/.test(values.phone || "")) errors.phone = "شماره معتبر وارد کنید.";
    } else {
      if (!values.password || values.password.length < 8 || !/\p{L}/u.test(values.password) || !/\d/.test(values.password)) errors.password = "حداقل ۸ کاراکتر، شامل حرف و عدد.";
      if (values.password !== values.confirmPassword) errors.confirmPassword = "تکرار رمز عبور یکسان نیست.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      if (mode === "register") {
        const result = await post("/api/auth/register", values);
        beginCode(result.challengeId!, values.phone, result.expiresIn);
      } else if (mode === "login" && method === "password") {
        await post("/api/auth/login", values);
        completeSignIn();
      } else if (mode === "login" || mode === "forgot") {
        const purpose = mode === "forgot" ? "reset" : passenger ? "passenger" : "login";
        const request: Record<string, string> = initialIdentifier && mode === "login" ? { identifier: initialIdentifier, purpose } : { phone: values.phone, purpose };
        const result = await post("/api/auth/otp/request", request);
        beginCode(result.challengeId!, initialIdentifier && mode === "login" ? initialIdentifier : values.phone, result.expiresIn);
      } else {
        await post("/api/auth/reset/complete", values);
        setStage("done");
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "ارتباط برقرار نشد. دوباره تلاش کنید.";
      if (message.includes("کد امنیتی")) setNeedsMfa(true);
      setError(message);
    } finally { setBusy(false); }
  }

  async function confirmCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{6}$/.test(code)) { setError("کد شش‌رقمی را وارد کنید."); return; }
    setBusy(true); setError("");
    try {
      const result = await post("/api/auth/otp/verify", { challengeId, code, purpose: mode === "forgot" ? "reset" : passenger ? "passenger" : mode });
      trackRegistrationResult(result, mode, challengeId);
      if (result.nameRequiredFor) setNameOwner(result.nameRequiredFor);
      else if (mode === "forgot") router.push(`/reset-password${suffix}`);
      else if (mode === "register" && !returnTo) setStage("done");
      else completeSignIn();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ارتباط برقرار نشد. دوباره تلاش کنید.");
    } finally { setBusy(false); }
  }

  function completeSignIn() {
    if (onSignedIn) onSignedIn();
    else router.replace(destination);
    router.refresh();
  }

  async function resend() {
    if (busy || seconds > 0) return;
    setBusy(true); setError("");
    try {
      const result = mode === "register"
        ? await post("/api/auth/otp/resend", { challengeId })
        : await post("/api/auth/otp/request", initialIdentifier && mode === "login" ? { identifier: initialIdentifier, purpose: "login" } : { phone, purpose: mode === "forgot" ? "reset" : passenger ? "passenger" : "login" });
      beginCode(result.challengeId!, phone, result.expiresIn);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ارسال دوباره ممکن نشد.");
    } finally { setBusy(false); }
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await post("/api/auth/name", {
        expectedUserId: nameOwner,
        firstName: String(fields.get("firstName") || ""),
        lastName: String(fields.get("lastName") || "")
      });
      completeSignIn();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ذخیره نام انجام نشد.");
    } finally { setBusy(false); }
  }

  if (nameOwner) return (
    <form className={`${styles.form} ${styles.nameCard}`} data-name-step method="post" onSubmit={saveName}>
      <Image src={logo} alt="قسطی‌رو" className={styles.nameLogo} />
      <h2>نام شما چیست؟</h2>
      <div className={styles.nameGrid}>
        <label className={styles.field}>نام<input name="firstName" autoComplete="given-name" required minLength={2} maxLength={40} autoFocus /></label>
        <label className={styles.field}>نام خانوادگی<input name="lastName" autoComplete="family-name" required minLength={2} maxLength={40} /></label>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <button className={styles.submit} aria-busy={busy} disabled={busy}>{busy ? "در حال ذخیره…" : "ذخیره و ادامه"}</button>
    </form>
  );

  if (stage === "done") return (
    <div className={styles.success} role="status">
      <span className={styles.successMark} aria-hidden="true">✓</span>
      <h2>{mode === "register" ? "حساب شما آماده است" : "رمز عبور تغییر کرد"}</h2>
      <p>{mode === "register" ? "حالا می‌توانید سفرها را ببینید و حساب خود را مدیریت کنید." : "با رمز تازه وارد حساب خود شوید."}</p>
      <Link className={styles.submit} href={mode === "register" ? destination : `/login${suffix}`}>{mode === "register" ? "رفتن به حساب کاربری" : "ورود به حساب"}</Link>
      {mode === "register" ? <Link className={styles.mutedLink} href="/tours">جست‌وجوی سفر</Link> : null}
    </div>
  );

  if (stage === "code") return (
    <form className={styles.form} method="post" onSubmit={confirmCode} noValidate>
      <div className={styles.step}>مرحلهٔ {mode === "register" ? "۲ از ۲" : "۲ از ۲"} <span>تأیید شماره</span></div>
      <h2>کد تأیید را وارد کنید</h2>
      <p className={styles.intro}>{passenger ? <>کد شش‌رقمی برای <b dir="ltr">{phone}</b> ارسال شد.</> : mode === "login" ? "اگر حساب شما از ورود پیامکی پشتیبانی کند، کد به موبایل ثبت‌شده در حساب ارسال می‌شود." : <>کد شش‌رقمی برای <b dir="ltr">{phone}</b> ارسال شد.</>}</p>
      <label className={styles.field} htmlFor="otp-code">کد پیامک</label>
      <div className={styles.codeEntry} dir="ltr">
        <input id="otp-code" className={styles.codeInput} value={code} onChange={(event) => setCode(asciiDigits(event.target.value).replace(/\D/g, "").slice(0, 6))} inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" aria-invalid={Boolean(error)} aria-describedby={error ? "auth-error" : undefined} autoFocus />
        <div className={styles.codeSlots} aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => <span className={styles.codeSlot} key={index} data-current={index === Math.min(code.length, 5)}>
            {code[index] && <span className={styles.codeDigit} key={code[index]}>{code[index]}</span>}
          </span>)}
        </div>
      </div>
      <div className={styles.codeActions}><span>اعتبار کد: {timeLeft}</span><button type="button" onClick={resend} disabled={busy || seconds > 0}>ارسال دوباره کد</button></div>
      {error ? <p id="auth-error" className={styles.error} role="alert">{error}</p> : null}
      {passenger && error.includes("ورود امن") && <Link className={styles.textButton} href="/login?secure=1">ادامه با ورود امن</Link>}
      <button className={styles.submit} type="submit" aria-busy={busy} disabled={busy}>{busy ? "در حال بررسی…" : mode === "reset" ? "تأیید" : "تأیید و ادامه"}</button>
      <button className={styles.textButton} type="button" onClick={() => { setStage("form"); setError(""); }}>ویرایش اطلاعات</button>
    </form>
  );

  return (
    <form className={styles.form} method="post" onSubmit={submit} noValidate>
      {mode === "login" && !agency && !passenger ? <div className={styles.methodTabs} aria-label="روش ورود"><button type="button" className={method === "sms" ? styles.active : ""} aria-pressed={method === "sms"} onClick={() => { setMethod("sms"); setError(""); setFieldErrors({}); }}>با کد پیامکی</button><button type="button" className={method === "password" ? styles.active : ""} aria-pressed={method === "password"} onClick={() => { setMethod("password"); setError(""); setFieldErrors({}); }}>با رمز عبور</button></div> : null}

      {mode === "register" ? <div className={styles.nameGrid}>
        <label className={styles.field}>نام<input name="firstName" autoComplete="given-name" aria-invalid={Boolean(fieldErrors.firstName)} aria-describedby={fieldErrors.firstName ? "firstName-error" : undefined} /><FieldError id="firstName-error" text={fieldErrors.firstName} /></label>
        <label className={styles.field}>نام خانوادگی<input name="lastName" autoComplete="family-name" aria-invalid={Boolean(fieldErrors.lastName)} aria-describedby={fieldErrors.lastName ? "lastName-error" : undefined} /><FieldError id="lastName-error" text={fieldErrors.lastName} /></label>
      </div> : null}

      {mode === "login" && method === "password" ? <label className={styles.field}>{agency ? "نام کاربری آژانس" : "ایمیل یا شماره موبایل"}<input name="identifier" placeholder={agency ? "ایمیل یا شماره موبایل حساب آژانس" : undefined} defaultValue={initialIdentifier} readOnly={Boolean(initialIdentifier)} autoComplete="username" dir="ltr" aria-invalid={Boolean(fieldErrors.identifier)} aria-describedby={fieldErrors.identifier ? "identifier-error" : undefined} /><FieldError id="identifier-error" text={fieldErrors.identifier} /></label> : null}
      {mode === "register" || mode === "forgot" || (mode === "login" && method === "sms" && !initialIdentifier) ? <label className={styles.field}>شماره موبایل{account && " *"}<input name="phone" required={account} defaultValue={passenger ? phone : initialIdentifier && !initialIdentifier.includes("@") ? initialIdentifier : undefined} type="tel" inputMode="numeric" autoComplete="tel-national" dir="ltr" placeholder={account ? "09123456789" : "09xxxxxxxxx"} aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={fieldErrors.phone ? "phone-error" : undefined} /><FieldError id="phone-error" text={fieldErrors.phone} /></label> : null}
      {mode === "register" ? <label className={styles.field}>آدرس ایمیل<input name="email" defaultValue={initialIdentifier?.includes("@") ? initialIdentifier : undefined} type="email" autoComplete="email" dir="ltr" placeholder="example@email.com" aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "email-error" : undefined} /><FieldError id="email-error" text={fieldErrors.email} /></label> : null}
      {account && method === "sms" && <p className={styles.hint}>اگر حساب ندارید، با تأیید شماره برایتان حساب می‌سازیم.</p>}
      {mode === "login" && method === "sms" && !passenger && <p className={styles.hint}>یک کد شش‌رقمی به شمارهٔ ثبت‌شده در حساب شما می‌فرستیم.</p>}
      {mode === "forgot" ? <p className={styles.hint}>برای شمارهٔ ثبت‌شده در حساب، کد تغییر رمز می‌فرستیم.</p> : null}

      {(mode === "register" || mode === "reset" || (mode === "login" && method === "password")) ? <label className={styles.field}>رمز عبور<div className={styles.passwordWrap}><input name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} onChange={(event) => setPasswordValue(event.target.value)} aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? "password-error" : undefined} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "پنهان کردن رمز" : "نمایش رمز"}><span className={styles.toggleText}>{showPassword ? "پنهان" : "نمایش"}</span>
          <svg className={styles.eye} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {showPassword ? <><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.1"/></> :
              <path d="M2 9c5 8 15 8 20 0M5 12l-2 3m6-1-1 4m7-4 1 4m3-6 2 3"/>}
          </svg></button></div><FieldError id="password-error" text={fieldErrors.password} /></label> : null}
      {(mode === "register" || mode === "reset") ? <><div className={styles.strength} aria-live="polite"><div aria-hidden="true"><span data-on={strength >= 1} /><span data-on={strength >= 2} /><span data-on={strength >= 3} /></div><small>{strength === 0 ? "قدرت رمز" : strength === 3 ? "قوی" : strength === 2 ? "متوسط" : "ضعیف"}</small></div><label className={styles.field}>تکرار رمز عبور<input name="confirmPassword" type={showPassword ? "text" : "password"} autoComplete="new-password" aria-invalid={Boolean(fieldErrors.confirmPassword)} aria-describedby={fieldErrors.confirmPassword ? "confirm-error" : undefined} /><FieldError id="confirm-error" text={fieldErrors.confirmPassword} /></label><p className={styles.hint}>رمز باید حداقل ۸ کاراکتر و شامل حرف و عدد باشد.</p></> : null}
      {mode === "login" && method === "password" ? <><div className={styles.auxRow}><span>نشست شما تا یک روز فعال می‌ماند.</span><Link href={`/forgot-password${suffix}`}>رمز را فراموش کرده‌اید؟</Link></div>{needsMfa ? <label className={styles.field}>کد امنیتی حساب<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} /></label> : null}</> : null}
      {mode === "register" ? <div className={styles.terms}><label><input type="checkbox" name="terms" value="yes" aria-invalid={Boolean(fieldErrors.terms)} aria-describedby={fieldErrors.terms ? "terms-error" : undefined} /> <span>قوانین استفاده و <Link href="/privacy" target="_blank" rel="noopener noreferrer">حریم خصوصی</Link> را می‌پذیرم.</span></label><FieldError id="terms-error" text={fieldErrors.terms} /></div> : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <button className={styles.submit} type="submit" disabled={!ready || busy} aria-busy={busy}>{busy ? "لطفاً صبر کنید…" : agency ? "ورود به حساب آژانس" : mode === "login" ? (method === "sms" ? passenger && !account ? "دریافت کد تأیید" : "دریافت کد ورود" : "ورود به حساب") : mode === "register" ? "ساخت حساب و دریافت کد" : mode === "forgot" ? "دریافت کد تغییر رمز" : "ثبت رمز عبور جدید"}</button>
      {account && <button type="button" disabled={busy} className={styles.accountSwitch} onClick={() => {
        setMethod(method === "sms" ? "password" : "sms");
        setError(""); setFieldErrors({}); setNeedsMfa(false);
      }}>{method === "sms" ? "ورود با ایمیل و رمز عبور" : "ورود با کد پیامکی"}</button>}
      {mode === "forgot" || mode === "reset" ? <p className={styles.switch}><Link href={`/login${suffix}`}>بازگشت به ورود</Link></p> : null}
    </form>
  );
}
