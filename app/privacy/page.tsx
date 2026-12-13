import Link from "next/link";
import { AnalyticsPreference } from "@/components/analytics-preference";
import styles from "./privacy.module.css";

export default function PrivacyPage() {
  return <article className={styles.page}>
    <h1>حریم خصوصی و داده‌های حساب</h1>
    <section className={styles.card}>
      <h2>آمار بازدید گوگل</h2>
      <p>آمار بازدید به ما کمک می‌کند بفهمیم کدام صفحه‌ها و خدمات سفر بیشتر استفاده می‌شوند. اگر آمارگیری را خاموش کنید، بازدیدها و تعامل‌های بعدی شما در این مرورگر برای Google Analytics ارسال نمی‌شوند. جستجو، رزرو و پرداخت همچنان در دسترس‌اند.</p>
      <AnalyticsPreference />
      <details className={styles.details}>
        <summary>چه اطلاعاتی برای گوگل ارسال می‌شود؟</summary>
        <p>گوگل می‌تواند آمار بازدید صفحات عمومی و استفاده از خدمات را با کوکی و شناسهٔ مرورگر پردازش کند. برای کلیک روی تلفن یا ایمیل، فقط نوع راه ارتباطی ثبت می‌شود.</p>
        <p>متن جستجو، پارامترهای نشانی صفحه، شماره تلفن، ایمیل، متن پیام و مشخصات مسافران به این سرویس ارسال نمی‌شوند. صفحات حساب، داشبورد، ورود، مشخصات مسافران و پرداخت نیز از این آمارگیری کنار گذاشته شده‌اند.</p>
        <p>تبلیغات شخصی‌سازی‌شده و Google Signals در این اتصال غیرفعال‌اند. سایت به تنظیمات Do Not Track و Global Privacy Control مرورگر احترام می‌گذارد.</p>
        <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer">نحوهٔ استفادهٔ گوگل از داده‌های سایت‌های همکار</a>
      </details>
    </section>
    <section className={styles.card}>
      <h2>داده‌های حساب و سفر</h2>
      <p>قسطی رو از اطلاعات حساب، مدارک مسافران و سوابق پرداخت برای بررسی درخواست سفر و پیگیری خرید استفاده می‌کند. برای پرسش دربارهٔ این داده‌ها یا درخواست بررسی و حذف آن‌ها، با پشتیبانی تماس بگیرید.</p>
      <Link href="/contact">ارتباط با پشتیبانی</Link>
    </section>
  </article>;
}
