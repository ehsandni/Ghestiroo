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

export function DesktopAuthShell({ mode, next }: { mode: Mode; next?: string | string[] }) {
  const copy = content[mode];
  const returnTo = safeAuthReturn(next);
  const suffix = returnTo ? `?next=${encodeURIComponent(returnTo)}` : "";
  return <section className={styles.page}>
    <div className={styles.layout}>
      <div className={styles.formSide}>
        <div className={styles.inner}>
          <Link className={styles.back} href="/home">← بازگشت به سایت</Link>
          {(mode === "login" || mode === "register") ? <h1 className={styles.srOnly}>{copy.title}</h1> : <div className={styles.heading}><span className={styles.eyebrow}>{copy.eyebrow}</span><h1>{copy.title}</h1><p>{copy.description}</p></div>}
          {(mode === "login" || mode === "register") ? <nav className={styles.nav} aria-label="حساب کاربری"><Link href={`/login${suffix}`} aria-current={mode === "login" ? "page" : undefined}>ورود به حساب</Link><Link href={`/register${suffix}`} aria-current={mode === "register" ? "page" : undefined}>ساخت حساب</Link><Link href="/agency-registration">ثبت‌نام آژانس</Link></nav> : null}
          <AuthForm mode={mode} />
          <p className={styles.assurance}>اطلاعات حساب شما فقط برای ورود و مدیریت سفر استفاده می‌شود.</p>
        </div>
      </div>
      <AuthSlideshow />
    </div>
  </section>;
}
