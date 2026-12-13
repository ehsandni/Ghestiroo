import Link from "next/link";
import { HomeSearchIcon, type SearchIconName } from "@/components/home-search-icon";
import styles from "./not-found.module.css";

const shortcuts: { label: string; href: string; icon: SearchIconName }[] = [
  { label: "تور", href: "/tours", icon: "tour" },
  { label: "پرواز", href: "/flights", icon: "flight" },
  { label: "هتل", href: "/hotels", icon: "hotel" },
  { label: "ویزا", href: "/services?type=visa", icon: "visa" },
  { label: "مقصدها", href: "/destinations", icon: "domestic" },
];

export default function NotFound() {
  return (
    <section className={styles.page} aria-labelledby="not-found-title">
      <div className={styles.content}>
        <div className={styles.code} dir="ltr" aria-hidden="true">
          <span>4</span><span className={styles.zero}>0</span><span>4</span>
        </div>
        <h1 id="not-found-title" className={styles.title}>
          <span className={styles.screenReaderOnly}>خطای ۴۰۴: </span>
          این صفحه پیدا نشد
        </h1>
        <p className={styles.description}>
          آدرس اشتباه است یا این صفحه جابه‌جا شده است.
        </p>
        <Link className={styles.homeButton} href="/home">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10Z" />
            <path d="M9 21v-8h6v8" />
          </svg>
          بازگشت به خانه
        </Link>
        <nav className={styles.shortcuts} aria-label="دسترسی سریع به خدمات سفر">
          <p className={styles.shortcutLabel}>یا از این مسیرها ادامه دهید</p>
          <ul className={styles.shortcutList}>
            {shortcuts.map((shortcut) => (
              <li key={shortcut.href} className={shortcut.icon === "visa" ? "desktop-only" : undefined}>
                <Link className={styles.shortcut} href={shortcut.href}>
                  <HomeSearchIcon name={shortcut.icon} />
                  {shortcut.label}
                </Link>
              </li>
            ))}
            <li className="phone-only"><Link className={styles.shortcut} href="/visas"><HomeSearchIcon name="visa" />ویزا</Link></li>
            <li className="phone-only"><Link className={styles.shortcut} href="/trains"><HomeSearchIcon name="train" />قطار</Link></li>
            <li className="phone-only"><Link className={styles.shortcut} href="/buses"><HomeSearchIcon name="bus" />اتوبوس</Link></li>
          </ul>
        </nav>
      </div>
    </section>
  );
}
