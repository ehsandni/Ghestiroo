import Link from "next/link";
import { DashboardIcon } from "./dashboard-icon";
import styles from "./dashboard.module.css";

/** Presentation only: no installment or payment source is connected yet. */
export function InstallmentsPanel({ view }: { view: "schedule" | "history" }) {
  return (
    <section className={styles.installments} aria-labelledby="installments-heading">
      <div className={styles.installmentIntro}>
        <span className={styles.installmentEmblem}><DashboardIcon name="calendar" /></span>
        <div>
          <h2 id="installments-heading" tabIndex={-1}>برنامهٔ پرداخت شما</h2>
          <p>قسط بعدی، ماندهٔ اقساط و رسیدهای پرداخت را از همین‌جا دنبال کنید.</p>
        </div>
      </div>

      <dl className={styles.installmentStats}>
        <div><dt><DashboardIcon name="calendar" />سررسید بعدی</dt><dd><span aria-label="اطلاعات در دسترس نیست">—</span><small>تاریخ پرداخت قسط پیشِ رو</small></dd></div>
        <div><dt><DashboardIcon name="wallet" />ماندهٔ اقساط</dt><dd><span aria-label="اطلاعات در دسترس نیست">—</span><small>مجموع مبلغ باقی‌مانده</small></dd></div>
        <div><dt><DashboardIcon name="receipt" />اقساط پرداخت‌شده</dt><dd><span aria-label="اطلاعات در دسترس نیست">—</span><small>تعداد پرداخت‌های تأییدشده</small></dd></div>
      </dl>

      <section className={styles.nextPayment} aria-labelledby="next-payment-heading">
        <div className={styles.nextPaymentCopy}>
          <span className={styles.paymentLabel}>پرداخت ماهانه</span>
          <h3 id="next-payment-heading">قسط بعدی شما</h3>
          <p>پس از ثبت خرید اقساطی و فعال‌شدن برنامهٔ پرداخت، مبلغ و سررسید قسط بعدی اینجا نمایش داده می‌شود.</p>
          <span className={styles.paymentStatus}><DashboardIcon name="clock" />در انتظار برنامهٔ اقساط</span>
        </div>
        <div className={styles.paymentAction}>
          <span>مبلغ قابل پرداخت</span>
          <strong aria-label="مبلغ در دسترس نیست">—</strong>
          <button type="button" disabled aria-describedby="payment-unavailable"><DashboardIcon name="wallet" />پرداخت قسط</button>
          <small id="payment-unavailable">پرداخت آنلاین هنوز فعال نشده است.</small>
        </div>
      </section>

      <section className={styles.installmentRecords} aria-labelledby="installment-records-heading">
        <div className={styles.recordsHeading}>
          <h3 id="installment-records-heading">جزئیات اقساط</h3>
          <span>سررسیدها و سابقهٔ پرداخت</span>
        </div>
        <nav className={styles.filters} aria-label="بخش‌های اقساط">
          <Link href="/dashboard?section=installments#installment-records-heading" scroll={false} aria-current={view === "schedule" ? "page" : undefined}>برنامهٔ اقساط</Link>
          <Link href="/dashboard?section=installments&view=history#installment-records-heading" scroll={false} aria-current={view === "history" ? "page" : undefined}>رسیدهای پرداخت</Link>
        </nav>
        <div className={styles.recordsEmpty}>
          <span className={styles.recordsIcon}><DashboardIcon name={view === "history" ? "receipt" : "calendar"} /></span>
          <h4>{view === "history" ? "رسیدهای پرداخت شما اینجا قرار می‌گیرند" : "برنامهٔ اقساطی برای نمایش در دسترس نیست"}</h4>
          <p>{view === "history" ? "پس از فعال‌شدن پرداخت آنلاین، رسید هر پرداخت تأییدشده در این بخش قابل پیگیری خواهد بود." : "با فعال‌شدن برنامهٔ خرید، مبلغ هر قسط، تاریخ سررسید و وضعیت پرداخت آن را در این بخش می‌بینید."}</p>
        </div>
      </section>
      <p className={styles.installmentNote}><DashboardIcon name="info" />اطلاعات اقساط هنوز به حساب متصل نشده است؛ مبلغ و سررسیدی برای نمایش نداریم.</p>
    </section>
  );
}
