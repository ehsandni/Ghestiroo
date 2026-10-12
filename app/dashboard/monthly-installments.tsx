"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DashboardIcon } from "./dashboard-icon";
import { installmentProgress, installmentTotal, remainingInstallments, selectInstallments, type InstallmentPlan } from "./installment-progress";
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
      amountToman: 2_500_000, paidAt: index < 2 ? atMonth(nextOffset + index - 2) : null
    }))
  };
}

export function MonthlyInstallments({ plan = null }: { plan?: InstallmentPlan | null }) {
  const prefix = useId();
  const elementId = (name: string) => `${prefix}-${name}`;
  const [preview, setPreview] = useState<InstallmentPlan | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [selectionCount, setSelectionCount] = useState(1);
  const [result, setResult] = useState("");
  const review = useRef<HTMLDialogElement>(null);
  const resultElement = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (result) resultElement.current?.focus(); }, [result]);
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
      <button className={styles.previewButton} type="button" onClick={() => { setPreview(previewPlan(Date.now())); setSelectionCount(1); setResult(""); }}>دیدن نمونهٔ برنامهٔ اقساط<DashboardIcon name="arrow" /></button>
    </div>
  );

  const remaining = remainingInstallments(displayed);
  const paidCount = displayed.installments.length - remaining.length;
  const next = remaining[0];
  const total = installmentTotal(remaining);
  const { selected, total: selectedTotal } = selectInstallments(displayed, selectionCount);
  const choose = (count: number) => { setSelectionCount(count); setResult(""); };
  const simulateConfirmation = () => {
    // Deliberately preview-only. Real account balances must never be settled in the browser.
    if (plan || !preview || !selected.length || selectedTotal === null) return;
    const ids = new Set(selected.map(item => item.id));
    const paidAt = new Date().toISOString();
    setPreview({ ...preview, installments: preview.installments.map(item => ids.has(item.id) ? { ...item, paidAt } : item) });
    setSelectionCount(0);
    setResult(`فقط در نمونه: ${number.format(selected.length)} قسط به مبلغ ${number.format(selectedTotal)} تومان تسویه شد. هیچ پرداخت واقعی انجام نشده است.`);
    review.current?.close();
  };
  return (
    <div className={styles.monthlySchedule}>
      {!plan && <div className={styles.previewNotice}>
        <div><DashboardIcon name="info" /><span><strong>نمونهٔ نمایشی</strong>مبلغ‌ها آزمایشی‌اند؛ این برنامه متعلق به حساب شما نیست و پرداختی ایجاد نمی‌کند.</span></div>
        <button type="button" onClick={() => setPreview(null)}>بستن نمونه</button>
      </div>}
      <div className={styles.planSummary}>
        <div><span className={styles.paymentLabel}>ماه‌به‌ماه، با خیال آسوده</span><h4>{displayed.title}</h4><p>{next ? `نزدیک‌ترین سررسید: ${formatDate(next.dueAt)}` : "تمام اقساط این برنامه پرداخت شده‌اند."}</p></div>
        <dl><div><dt>پرداخت‌شده</dt><dd>{number.format(paidCount)}<small> قسط</small></dd></div><div><dt>باقی‌مانده</dt><dd>{number.format(remaining.length)}<small> قسط</small></dd></div><div><dt>ماندهٔ مبلغ</dt><dd>{total === null ? "—" : number.format(total)}<small>{total === null ? " ثبت نشده" : " تومان"}</small></dd></div></dl>
      </div>
      {result && <p className={styles.paymentResult} role="status" tabIndex={-1} ref={resultElement}>{result}</p>}
      {remaining.length > 0 && <fieldset className={styles.selectionPanel}>
        <legend>چند قسط را با هم پرداخت می‌کنید؟</legend>
        <p id={elementId("selection-rule")}>انتخاب از نزدیک‌ترین سررسید شروع می‌شود. با انتخاب هر ماه، تمام اقساط قبل از آن هم انتخاب می‌شوند؛ با برداشتن یک ماه، آن ماه و ماه‌های بعدی از انتخاب خارج می‌شوند.</p>
        <div className={styles.selectionControls}>
          <label htmlFor={elementId("installment-count")}>تعداد اقساط<select id={elementId("installment-count")} value={selected.length} onChange={event => choose(Number(event.target.value))} aria-describedby={elementId("selection-rule")}><option value={0}>انتخاب کنید</option>{remaining.map((item, index) => <option key={item.id} value={index + 1}>{number.format(index + 1)} قسط اول</option>)}</select></label>
          <button type="button" onClick={() => choose(1)}>فقط نزدیک‌ترین قسط</button>
          <button type="button" onClick={() => choose(remaining.length)}>انتخاب همه</button>
          <button type="button" onClick={() => choose(0)} disabled={!selected.length}>پاک‌کردن انتخاب</button>
        </div>
      </fieldset>}
      <div className={styles.scheduleCaption}><h4>ماه‌های باقی‌مانده</h4><span><span />حلقه، زمان باقی‌مانده تا سررسید است</span></div>
      <div className={styles.monthGrid}>
        {remaining.map((item, index) => {
          const progress = now === null ? null : installmentProgress(item.periodStartsAt, item.dueAt, now);
          const state = progress?.state ?? "unknown";
          const status = state === "overdue" ? "سررسید گذشته" : state === "upcoming" ? "ماه آینده" : state === "due" ? "کمتر از یک روز" : state === "active" ? "در بازهٔ پرداخت" : "در انتظار زمان‌بندی";
          const percent = Math.round(progress?.percent ?? 0);
          return <article key={item.id} className={styles.monthCard} data-state={state} data-selected={index < selected.length || undefined} aria-labelledby={elementId(`month-${item.id}`)}>
            <header><span>قسط {number.format(item.sequence)} از {number.format(displayed.installments.length)}</span><span className={styles.monthStatus}>{status}</span></header>
            <div className={styles.timeRing} role="progressbar" aria-label={`زمان باقی‌ماندهٔ قسط ${number.format(item.sequence)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ? percent : undefined} aria-valuetext={progress ? `${number.format(percent)} درصد زمان باقی‌مانده؛ ${status}` : "زمان نامشخص"}>
              <svg viewBox="0 0 160 160" aria-hidden="true"><circle className={styles.ringTrack} cx="80" cy="80" r="68" /><circle className={styles.ringValue} cx="80" cy="80" r="68" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - (progress?.percent ?? 0)} /><circle className={styles.ringInner} cx="80" cy="80" r="56" /></svg>
              <div className={styles.ringText}><strong>{progress ? number.format(progress.days) : "—"}</strong><span>{state === "overdue" ? "روز از سررسید" : "روز تا سررسید"}</span></div>
            </div>
            <h5 id={elementId(`month-${item.id}`)}>{formatDate(item.dueAt, true)}</h5>
            <p className={styles.monthAmount}>{item.amountToman === null ? <span>مبلغ پس از ثبت برنامه مشخص می‌شود</span> : <>{plan && "مانده: "}<strong>{number.format(item.amountToman)}</strong> تومان</>}</p>
            <dl className={styles.monthDates}><div><dt>{state === "upcoming" ? "شروع بازهٔ این قسط" : "مبدأ بازهٔ پرداخت"}</dt><dd>{formatDate(item.periodStartsAt)}</dd></div><div><dt>آخرین مهلت پرداخت</dt><dd>{formatDate(item.dueAt)}</dd></div></dl>
            <p className={styles.monthHint}>{state === "upcoming" ? "با شروع این بازه، حلقه به‌تدریج کم می‌شود." : state === "overdue" ? "مهلت این قسط گذشته است؛ وضعیت پرداخت را پیگیری کنید." : "زمان از پرداخت قبلی تا سررسید این قسط محاسبه می‌شود."}</p>
            <label className={styles.monthSelect}><input type="checkbox" checked={index < selected.length} onChange={() => choose(index < selected.length ? index : index + 1)} aria-describedby={elementId("selection-rule")} /><span>انتخاب قسط {number.format(item.sequence)}</span><small>{index < selected.length ? "انتخاب شده" : "تا این ماه"}</small></label>
          </article>;
        })}
      </div>
      {remaining.length === 0 && <div className={styles.recordsEmpty}><span className={styles.recordsIcon}><DashboardIcon name="receipt" /></span><h4>{plan ? "این برنامه تسویه شده است" : "برنامهٔ نمونه تسویه شد"}</h4><p>{plan ? "قسط باقی‌مانده‌ای در این برنامه وجود ندارد." : "همهٔ کارت‌های نمونه حذف شدند. این نتیجه صرفاً نمایشی است و با بستن نمونه بازنشانی می‌شود."}</p></div>}
      {remaining.length > 0 && <section className={styles.checkoutSummary} aria-labelledby={elementId("checkout-heading")}>
        <div className={styles.checkoutDetails}><h4 id={elementId("checkout-heading")}>خلاصهٔ پرداخت{!plan && " نمونه"}</h4><p aria-live="polite" aria-atomic="true">{number.format(selected.length)} قسط انتخاب شده · جمع: {selectedTotal === null ? "مبلغ نامشخص" : `${number.format(selectedTotal)} تومان`}</p>
          {selected.length > 0 && <details><summary>مشاهدهٔ ماه‌های انتخاب‌شده</summary><ul>{selected.map(item => <li key={item.id}><span>قسط {number.format(item.sequence)} · {formatDate(item.dueAt)}</span><span>{item.amountToman === null ? "نامشخص" : `${number.format(item.amountToman)} تومان`}</span></li>)}</ul></details>}
        </div>
        <div className={styles.checkoutAction}><strong>{selectedTotal === null ? "—" : number.format(selectedTotal)} <small>تومان</small></strong><button type="button" disabled={Boolean(plan) || selected.length === 0 || selectedTotal === null} aria-describedby={elementId("monthly-payment-unavailable")} onClick={() => review.current?.showModal()}><DashboardIcon name="wallet" />{plan ? "ادامه و پرداخت" : "مرور پرداخت نمونه"}</button></div>
      </section>}
      <p id={elementId("monthly-payment-unavailable")} className={styles.installmentNote}><DashboardIcon name="info" />پرداخت آنلاین اقساط هنوز متصل نیست. بدهی و کارت‌های حساب فقط پس از تأیید پرداخت توسط سرور به‌روز می‌شوند؛ لغو یا پرداخت ناموفق بدهی را تغییر نمی‌دهد.</p>
      {!plan && <dialog ref={review} className={styles.paymentDialog} aria-labelledby={elementId("payment-review-heading")} aria-describedby={elementId("preview-review-description")}>
        <span className={styles.paymentLabel}>پیش‌نمایش تجربهٔ پرداخت</span><h3 id={elementId("payment-review-heading")}>مرور پرداخت نمونه</h3><p id={elementId("preview-review-description")}>این پنجره درگاه بانکی نیست. مبلغی برداشت نمی‌شود؛ فقط نتیجهٔ موفق پرداخت را در همین نمونه می‌بینید.</p>
        <ul>{selected.map(item => <li key={item.id}><span>قسط {number.format(item.sequence)} · {formatDate(item.dueAt)}</span><strong>{item.amountToman === null ? "—" : number.format(item.amountToman)} تومان</strong></li>)}</ul>
        <div className={styles.reviewTotal}><span>جمع مبلغ نمونه</span><strong>{selectedTotal === null ? "—" : number.format(selectedTotal)} تومان</strong></div>
        <div className={styles.reviewActions}><button type="button" onClick={simulateConfirmation} disabled={!selected.length || selectedTotal === null}>شبیه‌سازی تأیید موفق</button><button type="button" onClick={() => review.current?.close()}>انصراف و بازگشت</button></div>
      </dialog>}
    </div>
  );
}
