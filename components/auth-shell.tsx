"use client";
import { DesktopAuthShell } from "./desktop-auth-shell";
import { usePhoneLayout } from "./use-phone-layout";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthSlideshow } from "@/components/auth-slideshow";
import styles from "./auth-shell.module.css";
import { safeAuthReturn } from "@/lib/purchase-return";

type Mode = "login" | "register" | "forgot" | "reset";
const content: Record<Mode, { eyebrow: string; title: string; description: string }> = {
  login: { eyebrow: "", title: "ورود به حساب", description: "" },
  register: { eyebrow: "", title: "ساخت حساب", description: "" },
  forgot: { eyebrow: "بازیابی دسترسی", title: "رمز عبورتان را تازه کنید.", description: "شمارهٔ ثبت‌شده در حساب را وارد کنید تا کد تأیید بفرستیم." },
  reset: { eyebrow: "آخرین قدم", title: "یک رمز تازه انتخاب کنید.", description: "رمزی امن انتخاب کنید که فقط خودتان آن را بدانید." }
};

function PhoneAuthShell({ mode, next, passenger = false }: { mode: Mode; next?: string | string[]; passenger?: boolean }) {
  const copy = content[mode];
  const phone = usePhoneLayout();
  const returnTo = safeAuthReturn(next);
  const suffix = returnTo ? `?next=${encodeURIComponent(returnTo)}` : "";
  return <section className={styles.page} data-access-mode={mode}>
    <div className={mode === "login" ? `${styles.layout} ${styles.compactLogin}` : styles.layout}>
      <div className={styles.formSide}>
        <div className={styles.inner}>
          <Link className={styles.back} href="/home">← بازگشت به سایت</Link>
          {mode === "login" && passenger && <div className={`phone-only ${styles.accessMark}`} aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
              <circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>
            </svg>
          </div>}
          {mode === "login" ? <h1 className={styles.loginTitle}>ورود یا ثبت‌نام</h1> : mode === "register" ? <h1 className={styles.srOnly}>{copy.title}</h1> : <div className={styles.heading}><span className={styles.eyebrow}>{copy.eyebrow}</span><h1>{copy.title}</h1><p>{copy.description}</p></div>}
          {(mode === "login" || mode === "register") ? <nav className={styles.nav} aria-label={returnTo === "/agency-registration" ? "حساب آژانس" : "حساب کاربری"}><Link href={`/login${suffix}`} aria-current={mode === "login" ? "page" : undefined}>{returnTo === "/agency-registration" ? "ورود آژانس" : "ورود به حساب"}</Link><Link href={`/register${suffix}`} aria-current={mode === "register" ? "page" : undefined}>{returnTo === "/agency-registration" ? "ساخت حساب آژانس" : "ساخت حساب"}</Link></nav> : null}
          {mode === "login" && passenger && <p className={`phone-only ${styles.prompt}`}>شمارهٔ موبایل خود را وارد کنید تا کد تأیید برایتان پیامک شود.</p>}
          <AuthForm mode={mode} returnTo={returnTo} passenger={passenger && phone} agency={mode === "login" && returnTo === "/agency-registration"} />
          <p className={styles.assurance}>اطلاعات حساب شما فقط برای ورود و مدیریت سفر استفاده می‌شود.</p>
        </div>
      </div>
      {mode !== "login" ? <AuthSlideshow /> : null}
    </div>
  </section>;
}

export function AuthShell(props: Parameters<typeof PhoneAuthShell>[0]) {return usePhoneLayout() ? <PhoneAuthShell {...props} /> : <DesktopAuthShell {...props} />;}
