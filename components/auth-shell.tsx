import Image from "next/image";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import styles from "./auth-shell.module.css";

type Mode = "login" | "register" | "forgot" | "reset";
const content: Record<Mode, { eyebrow: string; title: string; description: string }> = {
  login: { eyebrow: "خوش برگشتید", title: "سفر بعدی از اینجا شروع می‌شود.", description: "برای پیگیری سفرها و مدیریت حساب، وارد شوید." },
  register: { eyebrow: "شروع یک مسیر تازه", title: "حساب خودتان را بسازید.", description: "چند اطلاعات ضروری، یک تأیید کوتاه؛ بعد آمادهٔ سفر هستید." },
  forgot: { eyebrow: "بازیابی دسترسی", title: "رمز عبورتان را تازه کنید.", description: "شمارهٔ ثبت‌شده در حساب را وارد کنید تا کد تأیید بفرستیم." },
  reset: { eyebrow: "آخرین قدم", title: "یک رمز تازه انتخاب کنید.", description: "رمزی امن انتخاب کنید که فقط خودتان آن را بدانید." }
};

export function AuthShell({ mode }: { mode: Mode }) {
  const copy = content[mode];
  return <section className={styles.page}>
    <div className={styles.layout}>
      <div className={styles.formSide}>
        <div className={styles.inner}>
          <Link className={styles.back} href="/">← بازگشت به سایت</Link>
          <div className={styles.heading}><span className={styles.eyebrow}>{copy.eyebrow}</span><h1>{copy.title}</h1><p>{copy.description}</p></div>
          {(mode === "login" || mode === "register") ? <nav className={styles.nav} aria-label="حساب کاربری"><Link href="/login" aria-current={mode === "login" ? "page" : undefined}>ورود به حساب</Link><Link href="/register" aria-current={mode === "register" ? "page" : undefined}>ساخت حساب</Link></nav> : null}
          <AuthForm mode={mode} />
          <p className={styles.assurance}>اطلاعات حساب شما فقط برای ورود و مدیریت سفر استفاده می‌شود.</p>
        </div>
      </div>
      <aside className={styles.visual} aria-label="چشم‌انداز سفر"><Image src="/concepts/hero-luxury-minimal.png" alt="چشم‌انداز ساحلی در غروب با فضای آرام سفر" fill sizes="(max-width: 900px) 100vw, 48vw" priority className={styles.photo} /><div className={styles.photoShade} /><div className={styles.visualCopy}><span>قسطی روو · همراه سفر شما</span><h2>دورتر بروید،<br />آرام‌تر برنامه‌ریزی کنید.</h2><p>مسیر سفر از انتخاب‌های روشن شروع می‌شود.</p></div><div className={styles.photoIndex}>01 / 03 <span>ISTANBUL · SUNSET</span></div></aside>
    </div>
  </section>;
}
