"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { DashboardIcon } from "@/app/dashboard/dashboard-icon";
import { PurchaseDetails } from "@/components/purchase-details";
import styles from "./checkout.module.css";

type Plan = { months: number; cash: number | null; fee: number; down_payment: number; monthly_installment: number; last_installment: number; total: number; guarantee_amount: number; original_required: boolean; first_due: string; first_due_rule?: string; terms: string };
type CheckoutData = {
  request: { id: string; title: string; service: string; destination: string; travel_date: string; travelers: number };
  status: "ready" | "needs_quote" | "confirmed";
  case_id?: string;
  message?: string;
  plans: Plan[];
  default_months: number;
  fingerprint: string;
  currency: "IRT";
  details?: unknown;
};
const money = (value: number) => `${value.toLocaleString("fa-IR")} تومان`;
const date = (value: string) => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "long" }) : "پس از تأیید شرایط";
const services: Record<string, string> = { flight: "پرواز", train: "قطار", bus: "اتوبوس", tour: "تور", hotel: "هتل", visa: "ویزا", other: "خدمات سفر" };

export function Checkout({ requestId }: { requestId: string }) {
  const router = useRouter();
  const { run, show, pending: checking } = usePurchaseGuard();
  const [data, setData] = useState<CheckoutData | null>(null);
  const [months, setMonths] = useState<number | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [sessionRequired, setSessionRequired] = useState(false);
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const inFlight = useRef(false);
  const errorElement = useRef<HTMLDivElement>(null);
  const reload = useCallback(async () => {
    setLoading(true); setError(""); setAccepted(false);
    try {
      const response = await fetch(`/api/finance/requests/${requestId}/checkout`, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
      const result = await response.json();
      if (response.status === 401) setSessionRequired(true);
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "دریافت شرایط خرید انجام نشد.");
      if (!result.request || !Array.isArray(result.plans)) throw new Error("اطلاعات شرایط خرید کامل دریافت نشد.");
      setData(result); setSessionRequired(false); setMonths(result.default_months ?? result.plans[0]?.months ?? null);
    } catch (reason) { setData(null); setError(reason instanceof Error ? reason.message : "ارتباط کامل نشد؛ دوباره تلاش کنید."); }
    finally { setLoading(false); }
  }, [requestId]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { if (error) errorElement.current?.focus(); }, [error]);
  const plan = data?.plans.find(value => value.months === months);

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !plan || !accepted || loading || inFlight.current) return;
    const eligible = await run(async () => {
      if (inFlight.current) return;
      inFlight.current = true; setBusy(true); setError("");
      const body = new FormData();
      body.set("months", String(plan.months)); body.set("fingerprint", data.fingerprint); body.set("accepted", "yes");
      try {
        const response = await fetch(`/api/finance/requests/${requestId}/confirm`, { method: "POST", body, signal: AbortSignal.timeout(30_000) });
        const result = await response.json();
        if (response.status === 401) { setData(null); setAccepted(false); setSessionRequired(true); show({ status: "unauthenticated" }); }
        else if (result.code === "PROFILE_REQUIRED") show({ status: "incomplete", missing: [] });
        if (!response.ok) {
          if (response.status === 409) { setAccepted(false); setData(null); }
          throw new Error(typeof result.detail === "string" ? result.detail : "تأیید خرید انجام نشد.");
        }
        if (result.ok !== true || typeof result.case_id !== "string" || !/^[a-f0-9]{32}$/.test(result.case_id)) throw new Error("تأیید ثبت دریافت نشد؛ دوباره تلاش کنید. درخواست تکراری پروندهٔ جدید نمی‌سازد.");
        router.push(`/dashboard?section=unpaid#case-${result.case_id}`);
      } catch (reason) { setError(reason instanceof Error ? reason.message : "ارتباط کامل نشد؛ دوباره تلاش کنید."); }
      finally { inFlight.current = false; setBusy(false); }
    }, { returnTo: `/checkout/${requestId}` });
    if (!eligible) await reload();
  }

  return <div className={styles.page}>
    <nav className={styles.breadcrumb} aria-label="مسیر خرید"><Link href="/dashboard/requests">درخواست‌های من</Link><span aria-hidden="true">/</span><span>تأیید خرید</span></nav>
    <header className={styles.header}><span className={styles.eyebrow}>شرایط روشن، انتخاب با شما</span><h1>برنامهٔ پرداخت سفرتان را انتخاب کنید</h1><p>پیش از پرداخت، مبلغ نهایی و تعهد هر ماه را با دقت مرور کنید.</p></header>
    <ol className={styles.steps} aria-label="مراحل تکمیل خرید">{["تأیید شرایط", "پیش‌پرداخت", "ارسال و تأیید چک", "فعال‌شدن اقساط"].map((label, index) => <li key={label} aria-current={index === 0 ? "step" : undefined}><span>{(index + 1).toLocaleString("fa-IR")}</span>{label}</li>)}</ol>
    {error && <div className={styles.error} role="alert" tabIndex={-1} ref={errorElement}><p>{error}</p><button type="button" onClick={() => void reload()} disabled={busy || loading}>دریافت دوبارهٔ شرایط</button></div>}
    {sessionRequired && <p><Link href={`/login?next=${encodeURIComponent(`/checkout/${requestId}`)}`}>ورود دوباره برای مشاهدهٔ شرایط خرید</Link></p>}
    {loading && <p className={styles.loading} role="status">در حال دریافت شرایط معتبر خرید…</p>}
    {!loading && data && <>
      <section className={styles.travel} aria-label="خلاصهٔ انتخاب سفر"><span className={styles.travelIcon}><DashboardIcon name="ticket" /></span><div><small>{services[data.request.service] || "خدمات سفر"}</small><h2>{data.request.title}</h2><p>{[data.request.destination, data.request.travel_date && date(data.request.travel_date), `${data.request.travelers.toLocaleString("fa-IR")} مسافر`].filter(Boolean).join(" · ")}</p></div></section>
      <PurchaseDetails snapshot={data.details} request={data.request} open />
      {data.status === "confirmed" ? <section className={styles.card}><h2>این خرید قبلاً تأیید شده است</h2><p>برای ادامهٔ پیش‌پرداخت و بررسی ضمانت، پروندهٔ خود را در حساب کاربری ببینید. هیچ پروندهٔ تکراری ایجاد نمی‌شود.</p><Link className={styles.primary} href={data.case_id ? `/dashboard/requests#case-${data.case_id}` : "/dashboard/requests"}>مشاهدهٔ پروندهٔ خرید <DashboardIcon name="arrow" /></Link></section> : data.status === "needs_quote" ? <section className={styles.card}><h2>منتظر تأیید شرایط سفر</h2><p>{data.message || "کارشناس باید قیمت، ظرفیت و شرایط قابل پرداخت را مشخص کند. پس از آماده‌شدن پیشنهاد، انتخاب اقساط در همین صفحه فعال می‌شود."}</p><p className={styles.notice}>در این مرحله مبلغی پرداخت نمی‌کنید؛ قیمت نامشخص یا ارزی تا تعیین شرایط قطعی، به تعهد مالی تبدیل نمی‌شود.</p><Link className={styles.primary} href={`/dashboard/requests#request-${requestId}`}>پیگیری و گفت‌وگو با کارشناس</Link><button className={styles.secondary} type="button" onClick={() => void reload()}>بررسی دوبارهٔ شرایط</button></section> : <form onSubmit={confirm} className={styles.layout}>
        <div className={styles.card}>
          <fieldset className={styles.choices} disabled={busy || checking}>
            <legend>در چند ماه پرداخت می‌کنید؟</legend><p>با تغییر دوره، مبلغ هر قسط و جمع نهایی از طرح تأییدشدهٔ سرور نمایش داده می‌شود.</p>
            <div className={styles.months}>{data.plans.map(option => <label key={option.months} data-selected={months === option.months}><input type="radio" name="months" value={option.months} checked={months === option.months} onChange={() => { setMonths(option.months); setAccepted(false); }} /><strong>{option.months.toLocaleString("fa-IR")}</strong><span>ماه</span></label>)}</div>
          </fieldset>
          {plan && <><div className={styles.terms}><h2>شرایط خرید و ضمانت</h2><p>{plan.terms}</p><dl><div><dt>مبلغ چک ضمانت</dt><dd>{money(plan.guarantee_amount)}</dd></div><div><dt>دریافت اصل چک</dt><dd>{plan.original_required ? "الزامی است" : "الزامی نیست"}</dd></div><div><dt>اولین سررسید پیشنهادی</dt><dd>{date(plan.first_due)}</dd></div></dl>{plan.first_due_rule === "one_calendar_month_after_guarantee_approval" && <p>سررسید قطعی قسط اول، یک ماه تقویمی پس از تأیید نهایی چک است. تاریخ نمایش‌داده‌شده برآورد امروز است و تا فعال‌شدن خرید، قسط سررسید نمی‌شود.</p>}</div><label className={styles.accept}><input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} required disabled={busy || checking} /><span>شرایط این خرید، مبلغ پیش‌پرداخت، چک ضمانت و برنامهٔ {plan.months.toLocaleString("fa-IR")} ماهه را خواندم و می‌پذیرم.</span></label></>}
          <p className={styles.notice}><DashboardIcon name="info" />تأیید این صفحه به‌تنهایی رزرو یا صدور قطعی نیست. پس از تأیید پیش‌پرداخت و چک، برنامهٔ اقساط فعال می‌شود؛ صدور خدمت را جداگانه در پرونده پیگیری کنید.</p>
        </div>
        <aside className={`${styles.card} ${styles.summary}`} aria-label="خلاصهٔ مبلغ خرید" aria-live="polite" aria-atomic="true"><h2>خلاصهٔ پرداخت</h2>{plan ? <><dl>{typeof plan.cash === "number" && <div><dt>قیمت نقدی خدمت</dt><dd>{money(plan.cash)}</dd></div>}<div><dt>پیش‌پرداخت</dt><dd>{money(plan.down_payment)}</dd></div><div className={styles.monthly}><dt>{plan.months.toLocaleString("fa-IR")} قسط؛ مبلغ هر قسط</dt><dd>{money(plan.monthly_installment)}</dd></div>{Number.isFinite(plan.last_installment) && plan.last_installment !== plan.monthly_installment && <div><dt>مبلغ قسط آخر</dt><dd>{money(plan.last_installment)}</dd></div>}{typeof plan.cash === "number" ? <div><dt>تفاوت قیمت نقدی و اقساطی</dt><dd>{money(plan.total - plan.cash)}</dd></div> : typeof plan.fee === "number" && <div><dt>کارمزد درج‌شده در پیشنهاد</dt><dd>{money(plan.fee)}</dd></div>}<div className={styles.total}><dt>مبلغ نهایی خرید</dt><dd>{money(plan.total)}</dd></div></dl><p>مبالغ به تومان است. جمع نهایی شامل پیش‌پرداخت و تمام اقساط است.</p><button className={styles.primary} disabled={!accepted || busy || checking}>{busy ? "در حال ثبت تأیید…" : "تأیید خرید و ادامهٔ پیش‌پرداخت"}<DashboardIcon name="arrow" /></button></> : <p>طرح قابل پرداختی برای این درخواست موجود نیست. شرایط را دوباره دریافت کنید.</p>}<small>خرید تأییدشده در «پرداخت‌نشده‌ها» ذخیره می‌شود؛ می‌توانید بعداً ادامه دهید.</small></aside>
      </form>}
    </>}
  </div>;
}
