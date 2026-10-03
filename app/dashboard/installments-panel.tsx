import Link from "next/link";
import { DashboardIcon } from "./dashboard-icon";
import { MonthlyInstallments } from "./monthly-installments";
import styles from "./dashboard.module.css";

/** Presentation only: no installment or payment source is connected yet. */
export function InstallmentsPanel({ view }: { view: "schedule" | "history" }) {
  return (
    <section className={styles.installments} aria-labelledby="installments-heading">
      <div className={styles.installmentIntro}>
        <span className={styles.installmentEmblem}><DashboardIcon name="calendar" /></span>
        <div>
          <h2 id="installments-heading" tabIndex={-1}>برنامهٔ پرداخت شما</h2>
          <p>هر ماه، یک قدم نزدیک‌تر به تسویه؛ سررسید هر قسط را در کارت همان ماه ببینید.</p>
        </div>
      </div>
      <section className={styles.installmentRecords} aria-labelledby="installment-records-heading">
        <div className={styles.recordsHeading}>
          <h3 id="installment-records-heading">جزئیات اقساط</h3>
          <span>زمان‌بندی روشن، پرداخت منظم</span>
        </div>
        <nav className={styles.filters} aria-label="بخش‌های اقساط">
          <Link href="/dashboard?section=installments#installment-records-heading" scroll={false} aria-current={view === "schedule" ? "page" : undefined}>برنامهٔ اقساط</Link>
          <Link href="/dashboard?section=installments&view=history#installment-records-heading" scroll={false} aria-current={view === "history" ? "page" : undefined}>رسیدهای پرداخت</Link>
        </nav>
        {view === "schedule" ? <MonthlyInstallments /> : <div className={styles.recordsEmpty}>
          <span className={styles.recordsIcon}><DashboardIcon name="receipt" /></span>
          <h4>رسیدهای پرداخت شما اینجا قرار می‌گیرند</h4>
          <p>پس از فعال‌شدن پرداخت آنلاین، رسید هر پرداخت تأییدشده در این بخش قابل پیگیری خواهد بود.</p>
        </div>}
      </section>
      <p className={styles.installmentNote}><DashboardIcon name="info" />اطلاعات اقساط هنوز به حساب متصل نشده است؛ مبلغ و سررسیدی برای نمایش نداریم.</p>
    </section>
  );
}
