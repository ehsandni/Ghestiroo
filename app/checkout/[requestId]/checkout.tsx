"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { DashboardIcon } from "@/app/dashboard/dashboard-icon";
import { PurchaseDetails } from "@/components/purchase-details";
import { PaymentModeChoice } from "@/components/payment-mode-choice";
import styles from "./checkout.module.css";

type Plan = { months: number; cash: number | null; fee: number; down_payment: number; monthly_installment: number; last_installment: number; total: number; guarantee_amount: number; original_required: boolean; first_due: string | null; first_due_rule?: string | null; terms: string };
type CheckoutData = {
  request: { id: string; title: string; service: string; destination: string; travel_date: string; travelers: number };
  status: "ready" | "needs_quote" | "confirmed";
  case_id?: string;
  message?: string;
  plans: Plan[];
  default_months: number;
  fingerprint: string;
  currency: "IRT";
  payment_mode?: "cash" | "installments";
  booking_flow?: boolean; deposit_percent?: number;
  capacity_review?: { status: string; note?: string; expires_at?: string };
  exchange?: { currency: string; rate: number; updated_at: string };
  details?: unknown;
};
const money = (value: number) => `${value.toLocaleString("fa-IR")} تومان`;
const date = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "long" }) : "پس از تأیید شرایط";
const services: Record<string, string> = { flight: "پرواز", train: "قطار", bus: "اتوبوس", tour: "تور", hotel: "هتل", visa: "ویزا", other: "خدمات سفر" };

export function Checkout({ requestId, initialMode = "installments" }: { requestId: string; initialMode?: "cash" | "installments" }) {
  const router = useRouter();
  const { run, show, pending: checking } = usePurchaseGuard();
  const [data, setData] = useState<CheckoutData | null>(null);
  const [mode, setMode] = useState<"cash" | "installments">(initialMode);
  const cash = mode === "cash";
  const [depositPercent, setDepositPercent] = useState(30);
  const [depositDraft, setDepositDraft] = useState("30");
  const loadSequence = useRef(0);
  const [months, setMonths] = useState<number | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [sessionRequired, setSessionRequired] = useState(false);
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const inFlight = useRef(false);
  const errorElement = useRef<HTMLDivElement>(null);
  const reload = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true); setError(""); setAccepted(false);
    try {
      const response = await fetch(`/api/finance/requests/${requestId}/checkout?deposit_percent=${depositPercent}&payment_mode=${mode}`, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
      const result = await response.json();
      if (response.status === 401) setSessionRequired(true);
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "دریافت شرایط خرید انجام نشد.");
      if (!result.request || !Array.isArray(result.plans)) throw new Error("اطلاعات شرایط خرید کامل دریافت نشد.");
      if (sequence !== loadSequence.current) return;
      if (result.status === "confirmed" && ["cash", "installments"].includes(result.payment_mode)) setMode(result.payment_mode);
      setData(result); setSessionRequired(false); setMonths(previous => result.plans.some((p: Plan) => p.months === previous) ? previous : result.default_months ?? result.plans[0]?.months ?? null);
    } catch (reason) { if (sequence !== loadSequence.current) return; setData(null); setError(reason instanceof Error ? reason.message : "ارتباط کامل نشد؛ دوباره تلاش کنید."); }
    finally { if (sequence === loadSequence.current) setLoading(false); }
  }, [requestId, depositPercent, mode]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { if (error) errorElement.current?.focus(); }, [error]);
  useEffect(() => {
    if (data?.status !== "needs_quote") return;
    const refresh = () => { if (document.visibilityState === "visible") void reload(); };
    const timer = window.setInterval(refresh, 20_000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [data?.status, reload]);
  const plan = data?.plans.find(value => value.months === months);

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !plan || !accepted || loading || inFlight.current) return;
    const eligible = await run(async () => {
      if (inFlight.current) return;
      inFlight.current = true; setBusy(true); setError("");
      const body = new FormData();
      if (data.booking_flow) body.set("deposit_percent", String(depositPercent));
      body.set("payment_mode", mode);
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
        router.push(data.booking_flow ? `/checkout/${requestId}/travelers` : `/dashboard?section=unpaid#case-${result.case_id}`);
      } catch (reason) { setError(reason instanceof Error ? reason.message : "ارتباط کامل نشد؛ دوباره تلاش کنید."); }
      finally { inFlight.current = false; setBusy(false); }
    }, { returnTo: `/checkout/${requestId}` });
    if (!eligible) await reload();
  }

  return <div className={styles.page}>
    <nav className={styles.breadcrumb} aria-label="مسیر خرید"><Link href="/dashboard/requests">درخواست‌های من</Link><span aria-hidden="true">/</span><span>تأیید خرید</span></nav>
    <header className={styles.header}><h1>تأیید خرید</h1></header>
    <ol className={styles.steps} aria-label="مراحل تکمیل خرید">{(cash ? (data?.booking_flow ? ["تأیید قیمت نقدی", "مشخصات مسافران", "پرداخت کامل", "بررسی و صدور"] : ["تأیید قیمت نقدی", "پرداخت کامل", "تأیید مالی", "مسافران و صدور"]) : data && ["tour", "hotel"].includes(data.request.service) ? ["انتخاب اقساط", "مشخصات مسافران", "پیش‌پرداخت", "بررسی و صدور"] : ["تأیید شرایط", "پیش‌پرداخت", "ارسال و تأیید چک", "فعال‌شدن اقساط"]).map((label, index) => <li key={label} aria-current={index === 0 ? "step" : undefined}><span>{(index + 1).toLocaleString("fa-IR")}</span>{label}</li>)}</ol>
    {error && <div className={styles.error} role="alert" tabIndex={-1} ref={errorElement}><p>{error}</p><button type="button" onClick={() => void reload()} disabled={busy || loading}>دریافت دوبارهٔ شرایط</button></div>}
    {sessionRequired && <p><Link href={`/login?next=${encodeURIComponent(`/checkout/${requestId}`)}`}>ورود دوباره برای مشاهدهٔ شرایط خرید</Link></p>}
    {loading && <p className={styles.loading} role="status">در حال دریافت شرایط معتبر خرید…</p>}
    <PaymentModeChoice value={mode} disabled={busy || checking || loading || data?.status === "confirmed"} onChange={value=>{setMode(value);setAccepted(false);setData(null);const url=new URL(window.location.href);url.searchParams.set("payment_mode",value);window.history.replaceState(null,"",url);}}/>
    {data && <>
      <section className={styles.travel} aria-label="خلاصهٔ انتخاب سفر"><span className={styles.travelIcon}><DashboardIcon name={data.request.service === "flight" ? "plane" : "ticket"} /></span><div><small>{services[data.request.service] || "خدمات سفر"}</small><h2>{data.request.title}</h2><p>{[data.request.destination && !data.request.title.includes(data.request.destination) && data.request.destination, data.request.travel_date && date(data.request.travel_date), `${data.request.travelers.toLocaleString("fa-IR")} مسافر`].filter(Boolean).join(" · ")}</p></div></section>
      <PurchaseDetails snapshot={data.details} omitOverview />
      {data.status === "confirmed" ? <section className={styles.card}><h2>این خرید قبلاً تأیید شده است</h2><p>ادامهٔ پرداخت و پیگیری صدور از حساب کاربری.</p><Link className={styles.primary} href={data.case_id ? `/dashboard/requests#case-${data.case_id}` : "/dashboard/requests"}>مشاهدهٔ پروندهٔ خرید <DashboardIcon name="arrow" /></Link></section> : data.status === "needs_quote" ? <section className={styles.card}><h2>{data.capacity_review?.status === "rejected" ? "ظرفیت این انتخاب تأیید نشد" : data.capacity_review?.status === "expired" ? "بررسی دوباره ظرفیت لازم است" : "منتظر تأیید شرایط سفر"}</h2>{data.capacity_review?.note && <p>{data.capacity_review.note}</p>}<p>{data.message || "پس از تأیید قیمت و ظرفیت، انتخاب اقساط فعال می‌شود."}</p><Link className={styles.primary} href={`/dashboard/requests#request-${requestId}`}>پیگیری و گفت‌وگو با کارشناس</Link><button className={styles.secondary} type="button" onClick={() => void reload()}>بررسی دوبارهٔ شرایط</button></section> : <form onSubmit={confirm} className={styles.layout}>
        <div className={styles.card}>
          {!cash && <fieldset className={styles.choices} disabled={busy || checking}>
            <legend>تعداد اقساط</legend>
            <div className={styles.months}>{data.plans.map(option => <label key={option.months} data-selected={months === option.months}><input type="radio" name="months" value={option.months} checked={months === option.months} onChange={() => { setMonths(option.months); setAccepted(false); }} /><strong>{option.months.toLocaleString("fa-IR")}</strong><span>ماه</span></label>)}</div>
          </fieldset>}
          {!cash && data.booking_flow && <section className={styles.depositChoice}><label>درصد پیش‌پرداخت دلخواه<input aria-label="درصد پیش‌پرداخت خرید" type="number" min="30" max="90" value={depositDraft} disabled={busy || checking} onChange={e => { setDepositDraft(e.target.value); setAccepted(false); const n = Number(e.target.value); if (Number.isInteger(n) && n >= 30 && n <= 90) setDepositPercent(n); }} /></label><input aria-label="تنظیم پیش‌پرداخت" type="range" min="30" max="90" value={depositPercent} disabled={busy || checking} onChange={e=>{ setDepositPercent(Number(e.target.value)); setDepositDraft(e.target.value); setAccepted(false); }} /><p>از ۳۰ تا ۹۰ درصد مبلغ پایه سفر. سود فقط برای مانده محاسبه می‌شود.</p>{plan && <strong>پیش‌پرداخت انتخابی: {money(plan.down_payment)}</strong>}</section>}
          {plan && <><div className={styles.terms}><h2>{cash ? "شرایط خرید نقدی" : "ضمانت خرید"}</h2>{!cash && <dl><div><dt>مبلغ چک ضمانت</dt><dd>{money(plan.guarantee_amount)}</dd></div><div><dt>تحویل اصل چک</dt><dd>{plan.original_required ? "الزامی" : "نیاز نیست"}</dd></div><div><dt>سررسید قسط اول</dt><dd>{plan.first_due_rule === "one_calendar_month_after_guarantee_approval" ? "یک ماه پس از تأیید نهایی چک" : date(plan.first_due)}</dd></div></dl>}<details className={styles.rules}><summary>شرایط و قوانین خرید</summary><p>{plan.terms}</p></details></div><label className={styles.accept}><input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} required disabled={busy || checking} /><span>{cash ? "قیمت نقدی، نرخ تبدیل و شرایط پرداخت کامل و صدور را می‌پذیرم." : `شرایط خرید و برنامهٔ ${plan.months.toLocaleString("fa-IR")} ماهه را می‌پذیرم.`}</span></label></>}
          <p className={styles.notice}><DashboardIcon name="info" />{cash ? "سود خرید نقدی صفر است؛ پس از پرداخت کامل، مالی و عملیات خرید را برای صدور بررسی می‌کنند." : "اقساط پس از تأیید پیش‌پرداخت و چک فعال می‌شود؛ صدور خدمت نیازمند تأیید مجموعه است."}</p>
        </div>
        <aside className={`${styles.card} ${styles.summary}`} aria-label="خلاصهٔ مبلغ خرید" aria-live="polite" aria-atomic="true"><h2>خلاصهٔ پرداخت</h2>{data.exchange && data.exchange.currency !== "IRT" && <p className={styles.notice}>هر {data.exchange.currency}: {money(data.exchange.rate)}. نرخ همین تأیید در خرید ذخیره می‌شود.</p>}{loading && <p role="status">به‌روزرسانی مبالغ…</p>}{plan ? <><dl>{typeof plan.cash === "number" && <div><dt>قیمت نقدی</dt><dd>{money(plan.cash)}</dd></div>}<div><dt>{cash ? "پرداخت کامل" : "پیش‌پرداخت"}</dt><dd>{money(plan.down_payment)}</dd></div>{!cash && <><div className={styles.monthly}><dt>{plan.months.toLocaleString("fa-IR")} قسط؛ مبلغ هر قسط</dt><dd>{money(plan.monthly_installment)}</dd></div>{Number.isFinite(plan.last_installment) && plan.last_installment !== plan.monthly_installment && <div><dt>مبلغ قسط آخر</dt><dd>{money(plan.last_installment)}</dd></div>}{typeof plan.cash === "number" ? <div><dt>تفاوت نقدی و اقساطی</dt><dd>{money(plan.total - plan.cash)}</dd></div> : typeof plan.fee === "number" && plan.fee > 0 && <div><dt>کارمزد</dt><dd>{money(plan.fee)}</dd></div>}</>}<div className={styles.total}><dt>مبلغ نهایی خرید</dt><dd>{money(plan.total)}</dd></div></dl><button className={styles.primary} disabled={!accepted || busy || checking || loading || (!cash && data.booking_flow && (!/^(?:[3-8]\d|90)$/.test(depositDraft)))}>{busy ? "در حال ثبت تأیید…" : data.booking_flow ? "تأیید و تکمیل مشخصات مسافران" : cash ? "تأیید خرید و پرداخت کامل" : "تأیید خرید و ادامهٔ پیش‌پرداخت"}<DashboardIcon name="arrow" /></button></> : <p>طرح پرداخت موجود نیست؛ شرایط را دوباره دریافت کنید.</p>}</aside>
      </form>}
    </>}
  </div>;
}
