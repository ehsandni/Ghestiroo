"use client";

import { useEffect, useState } from "react";
import { DashboardIcon } from "./dashboard-icon";
import { installmentProgress, remainingInstallments, type InstallmentPlan } from "./installment-progress";
import styles from "./dashboard.module.css";

const number = new Intl.NumberFormat("fa-IR");
const date = new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tehran" });
const month = new Intl.DateTimeFormat("fa-IR", { month: "long", year: "numeric", timeZone: "Asia/Tehran" });
function formatDate(value: string, monthOnly = false) {
  return Number.isFinite(Date.parse(value)) ? (monthOnly ? month : date).format(new Date(value)) : "تاریخ نامشخص";
}

/** Isolated visual preview only; never stored or presented as the customer's debt. */
function previewPlan(now: number): InstallmentPlan {
  const anchor = new Date(now);
  anchor.setUTCHours(12, 0, 0, 0);
  anchor.setUTCDate(1);
  const atMonth = (offset: number) => {
    const value = new Date(anchor);
    value.setUTCMonth(value.getUTCMonth() + offset);
    value.setUTCDate(20);
    return value.toISOString();
  };
  const nextOffset = Date.parse(atMonth(0)) > now ? 0 : 1;
  return {
    title: "نمونهٔ برنامهٔ ۶ ماهه",
    startedAt: atMonth(nextOffset - 3),
    installments: Array.from({ length: 6 }, (_, index) => ({
      id: `preview-${index}`, sequence: index + 1, dueAt: atMonth(nextOffset + index - 2),
      amountToman: null, paidAt: index < 2 ? atMonth(nextOffset + index - 2) : null
    }))
  };
}

export function MonthlyInstallments({ plan = null }: { plan?: InstallmentPlan | null }) {
  const [preview, setPreview] = useState<InstallmentPlan | null>(null);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, []);

  const displayed = plan ?? preview;
  if (!displayed) return (
    <div className={styles.recordsEmpty}>
      <span className={styles.recordsIcon}><DashboardIcon name="calendar" /></span>
      <h4>برنامهٔ اقساطی برای نمایش در دسترس نیست</h4>
      <p>پس از اتصال اطلاعات خرید، برای هر ماه باقی‌مانده یک کارت با مبلغ، سررسید و حلقهٔ زمان نمایش داده می‌شود.</p>
      <button className={styles.previewButton} type="button" onClick={() => setPreview(previewPlan(Date.now()))}>دیدن نمونهٔ برنامهٔ اقساط<DashboardIcon name="arrow" /></button>
    </div>
  );

  const remaining = remainingInstallments(displayed);
  const paidCount = displayed.installments.length - remaining.length;
  const next = remaining[0];
  const total = remaining.every(item => item.amountToman !== null) ? remaining.reduce((sum, item) => sum + (item.amountToman ?? 0), 0) : null;
  return (
    <div className={styles.monthlySchedule}>
      {!plan && <div className={styles.previewNotice}>
        <div><DashboardIcon name="info" /><span><strong>نمونهٔ نمایشی</strong>این برنامه متعلق به حساب شما نیست و پرداختی ایجاد نمی‌کند.</span></div>
        <button type="button" onClick={() => setPreview(null)}>بستن نمونه</button>
      </div>}
      <div className={styles.planSummary}>
        <div><span className={styles.paymentLabel}>ماه‌به‌ماه، با خیال آسوده</span><h4>{displayed.title}</h4><p>{next ? `نزدیک‌ترین سررسید: ${formatDate(next.dueAt)}` : "تمام اقساط این برنامه پرداخت شده‌اند."}</p></div>
        <dl><div><dt>پرداخت‌شده</dt><dd>{number.format(paidCount)}<small> قسط</small></dd></div><div><dt>باقی‌مانده</dt><dd>{number.format(remaining.length)}<small> قسط</small></dd></div><div><dt>ماندهٔ مبلغ</dt><dd>{total === null ? "—" : number.format(total)}<small>{total === null ? " ثبت نشده" : " تومان"}</small></dd></div></dl>
      </div>
      <div className={styles.scheduleCaption}><h4>ماه‌های باقی‌مانده</h4><span><span />حلقه، زمان باقی‌مانده تا سررسید است</span></div>
      <div className={styles.monthGrid}>
        {remaining.map((item, index) => {
          const progress = now === null ? null : installmentProgress(item.periodStartsAt, item.dueAt, now);
          const state = progress?.state ?? "unknown";
          const status = state === "overdue" ? "سررسید گذشته" : state === "upcoming" ? "ماه آینده" : state === "due" ? "کمتر از یک روز" : state === "active" ? "در بازهٔ پرداخت" : "در انتظار زمان‌بندی";
          const percent = Math.round(progress?.percent ?? 0);
          return <article key={item.id} className={styles.monthCard} data-state={state} aria-labelledby={`month-${item.id}`}>
            <header><span>قسط {number.format(item.sequence)} از {number.format(displayed.installments.length)}</span><span className={styles.monthStatus}>{status}</span></header>
            <div className={styles.timeRing} role="progressbar" aria-label={`زمان باقی‌ماندهٔ قسط ${number.format(item.sequence)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ? percent : undefined} aria-valuetext={progress ? `${number.format(percent)} درصد زمان باقی‌مانده؛ ${status}` : "زمان نامشخص"}>
              <svg viewBox="0 0 160 160" aria-hidden="true"><circle className={styles.ringTrack} cx="80" cy="80" r="68" /><circle className={styles.ringValue} cx="80" cy="80" r="68" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - (progress?.percent ?? 0)} /><circle className={styles.ringInner} cx="80" cy="80" r="56" /></svg>
              <div className={styles.ringText}><strong>{progress ? number.format(progress.days) : "—"}</strong><span>{state === "overdue" ? "روز از سررسید" : "روز تا سررسید"}</span></div>
            </div>
            <h5 id={`month-${item.id}`}>{formatDate(item.dueAt, true)}</h5>
            <p className={styles.monthAmount}>{item.amountToman === null ? <span>مبلغ پس از ثبت برنامه مشخص می‌شود</span> : <><strong>{number.format(item.amountToman)}</strong> تومان</>}</p>
            <dl className={styles.monthDates}><div><dt>{state === "upcoming" ? "شروع بازهٔ این قسط" : "مبدأ بازهٔ پرداخت"}</dt><dd>{formatDate(item.periodStartsAt)}</dd></div><div><dt>آخرین مهلت پرداخت</dt><dd>{formatDate(item.dueAt)}</dd></div></dl>
            <p className={styles.monthHint}>{state === "upcoming" ? "با شروع این بازه، حلقه به‌تدریج کم می‌شود." : state === "overdue" ? "مهلت این قسط گذشته است؛ وضعیت پرداخت را پیگیری کنید." : "زمان از پرداخت قبلی تا سررسید این قسط محاسبه می‌شود."}</p>
            <button type="button" disabled className={styles.monthPay} data-next={index === 0 || undefined} aria-describedby="monthly-payment-unavailable"><DashboardIcon name={state === "upcoming" ? "calendar" : "wallet"} />پرداخت قسط {number.format(item.sequence)}</button>
          </article>;
        })}
      </div>
      <p id="monthly-payment-unavailable" className={styles.installmentNote}><DashboardIcon name="info" />پرداخت آنلاین هنوز فعال نشده است. اقساط پرداخت‌شده از این فهرست کنار می‌روند و در سوابق پرداخت قرار می‌گیرند.</p>
    </div>
  );
}
