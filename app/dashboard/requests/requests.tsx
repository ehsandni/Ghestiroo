"use client";

import Link from "next/link";
import { readFinanceResponse, validateFinanceFiles } from "@/lib/finance-response";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PassengerDetails } from "./passenger-details";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { MonthlyInstallments } from "../monthly-installments";
import { PurchaseDetails } from "@/components/purchase-details";
import { checkoutJourneyPath, checkoutJourneyStep } from "@/lib/checkout-journey";
import { CheckoutSteps } from "@/app/checkout/[requestId]/checkout-steps";
import { createSubmissionKey } from "@/lib/submission-key";
import { activeInstallments, caseInstallmentPlan, matchesFinanceView, type FinanceCase, type FinanceView } from "./finance-model";
import { AvinaOrders } from "../avina-flights/orders";
import styles from "./requests.module.css";

type Data = { cases: FinanceCase[]; notifications: string[]; bank: Record<string, string>; gateway?: { available: boolean; reason: string; demo_available?: boolean }; summary?: { purchases: number; outstanding: number; overdue: number; paid: number; pending_payments: number; refunded: number; pending_refunds: number; demo_cases?: number } };
const money = (value: number) => value.toLocaleString("fa-IR") + " تومان";
const dates = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" }) : "هنوز تعیین نشده";
const messages: Record<FinanceView, { title: string; description: string }> = {
  all: { title: "هنوز پرونده‌ای به حساب تو متصل نشده", description: "پس از انتخاب سفر و تأیید برنامهٔ پرداخت، پروندهٔ خریدت اینجا قرار می‌گیرد." },
  unpaid: { title: "خریدی در انتظار تکمیل ندارید", description: "خریدهای در انتظار پرداخت یا تأیید مالی در این بخش هستند؛ خرید نقدی تسویه‌شده در سوابق خرید نمایش داده می‌شود." },
  installments: { title: "هنوز برنامهٔ اقساط فعالی ندارید", description: "پس از تأیید پیش‌پرداخت و تأیید نهایی چک توسط کارشناس، برنامهٔ دقیق ماه‌ها و سررسیدها در این بخش فعال می‌شود." },
  orders: { title: "خرید قبلی برای نمایش ندارید", description: "سوابق خریدهای صادرشده، تسویه‌شده و لغوشده در این بخش نگهداری می‌شود." },
};

export function FinanceRequests({ view = "all", flights = false, memberPanel = false }: { view?: FinanceView; flights?: boolean; memberPanel?: boolean }) {
  const [flightCount, setFlightCount] = useState<number | null>(null);
  const { run, show, pending: checking } = usePurchaseGuard();
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(""), [message, setMessage] = useState("");
  const [activeTask, setActiveTask] = useState<{ id: string; action: string; kind: FormDataEntryValue | null } | null>(null);
  const busy = activeTask !== null;
  const submitting = (id: string, action: string, kind?: string) =>
    activeTask?.id === id && activeTask.action === action && (!kind || activeTask.kind === kind);
  const [refreshing, setRefreshing] = useState(false);
  const [sessionRequired, setSessionRequired] = useState(false);
  const inFlight = useRef(false), privateSessionLost = useRef(false), refreshController = useRef<AbortController | null>(null), attempts = useRef<Record<string, string>>({});
  const clearPrivateView = useCallback(() => {
    privateSessionLost.current = true;
    setData(null); setMessage(""); setSessionRequired(true); attempts.current = {};
    setError("نشست شما پایان یافته است؛ برای مشاهدهٔ اطلاعات مالی دوباره وارد حساب شوید.");
  }, []);
  const reload = useCallback(async (quiet = false) => {
    if (quiet && refreshController.current) return;
    if (!quiet) setRefreshing(true);
    refreshController.current?.abort();
    const controller = new AbortController(); refreshController.current = controller;
    try {
      const response = await fetch("/api/finance/cases", { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]) });
      const result = await readFinanceResponse<Data & { detail?: string }>(response);
      if (response.status === 401) { if (!controller.signal.aborted) clearPrivateView(); return; }
      if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "دریافت اطلاعات انجام نشد.");
      if (!controller.signal.aborted) { setData(result); setSessionRequired(false); if (!quiet || privateSessionLost.current) setError(""); privateSessionLost.current = false; }
    } catch (reason) { if (!quiet && !controller.signal.aborted) setError(reason instanceof Error ? reason.message : "دریافت اطلاعات انجام نشد."); }
    finally {
      if (refreshController.current === controller) {
        refreshController.current = null;
        if (!quiet) setRefreshing(false);
      }
    }
  }, [clearPrivateView]);
  useEffect(() => {
    void reload();
    const refresh = () => { if (document.visibilityState === "visible" && !inFlight.current) void reload(true); };
    const timer = window.setInterval(refresh, 20_000);
    window.addEventListener("focus", refresh); document.addEventListener("visibilitychange", refresh);
    return () => { refreshController.current?.abort(); refreshController.current = null; window.clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [reload]);

  async function submit(event: FormEvent<HTMLFormElement>, id: string, action: string) {
    event.preventDefault(); if (inFlight.current || checking) return;
    const form = event.currentTarget, body = new FormData(form);
    const save = () => submitEligible(form, body, id, action);
    if (["accept", "passengers"].includes(action)) { if (!await run(save, { returnTo: `/dashboard/requests#case-${id}` })) await reload(true); }
    else await save();
  }
  async function submitEligible(form: HTMLFormElement, body: FormData, id: string, action: string) {
    if (inFlight.current) return;
    inFlight.current = true; setActiveTask({ id, action, kind: body.get("kind") }); setError(""); setMessage("");
    try {
      if (action === "gateway") { attempts.current[id] ||= createSubmissionKey(); body.set("submission_key", attempts.current[id]); }
      validateFinanceFiles(body);
      const response = await fetch(`/api/finance/cases/${id}/${action}`, { method: "POST", body, signal: AbortSignal.timeout(30_000) });
      const result = await readFinanceResponse<{detail?:string;code?:string;redirect_url:string}>(response);
      if (response.status === 401) { refreshController.current?.abort(); clearPrivateView(); show({ status: "unauthenticated" }); }
      else if (result.code === "PROFILE_REQUIRED") show({ status: "incomplete", missing: [] });
      if (!response.ok) {
        if (action === "gateway" && response.status === 409) { delete attempts.current[id]; await reload(true); }
        throw new Error(typeof result.detail === "string" ? result.detail : "ثبت درخواست انجام نشد.");
      }
      if (action === "gateway") {
        // Only the authenticated server supplies the destination; URL parameters never confirm payment.
        const destination = new URL(result.redirect_url);
        if (destination.protocol !== "https:" || destination.username || destination.password) throw new Error("نشانی امن درگاه دریافت نشد؛ با پشتیبانی تماس بگیرید.");
        window.location.assign(destination.href); return;
      }
      form.reset();
      setMessage(action === "demo-deposit" ? "پیش‌پرداخت آزمایشی ثبت شد؛ هیچ وجهی منتقل نشده است. ادامهٔ مراحل را در همین پرونده پیگیری کنید." : action === "accept" ? "قرارداد پذیرفته شد؛ پرونده برای رزرو ارسال شد." : action === "passengers" ? "اطلاعات مسافران ثبت شد و منتظر بررسی عملیات است." : "مدارک ثبت شد و منتظر بررسی واحد مالی است.");
      await reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ثبت درخواست انجام نشد."); }
    finally { inFlight.current = false; setActiveTask(null); }
  }
  const cases = data?.cases.filter(item => matchesFinanceView(item, view));
  return <div className={styles.finance}>
    {(data?.gateway?.demo_available || data?.cases.some(item => item.demo)) && <aside className={styles.demoNotice} role="note"><strong>حالت بررسی آزمایشی</strong><p>دکمهٔ پرداخت آزمایشی پولی جابه‌جا نمی‌کند. پرونده‌های آزمایشی با برچسب مشخص می‌شوند و در جمع پرداخت‌ها و بدهی واقعی حساب محاسبه نمی‌شوند.</p></aside>}
    <div className={styles.toolbar}><p>{view === "unpaid" ? "پرداخت و تکمیل بررسی خریدهای شما" : view === "installments" ? "برنامهٔ واقعی اقساط و وضعیت پرداخت‌های تأییدشده" : "جزئیات مالی و مراحل پرونده‌های شما"}</p><button type="button" onClick={() => void reload()} aria-busy={refreshing} disabled={busy || refreshing}>{refreshing ? "در حال به‌روزرسانی…" : "به‌روزرسانی وضعیت"}</button></div>
    <div aria-live="polite">{error && <p className={styles.error} role="alert">{error} <button type="button" onClick={() => void reload()} disabled={busy || refreshing}>تلاش دوباره</button></p>}{message && <p className={styles.success}>{message}</p>}</div>
    {sessionRequired && <p><Link href={`/login?next=${encodeURIComponent(view === "all" ? "/dashboard/requests" : `/dashboard?section=${view}`)}`}>ورود دوباره برای مشاهدهٔ پرونده‌ها</Link></p>}
    {!data && !error && <p className="load-label" role="status">در حال دریافت پرونده‌ها…</p>}
    {flights && !sessionRequired && <AvinaOrders unpaid={view === "unpaid"} onCount={setFlightCount} />}
    {cases?.length === 0 && (!flights || flightCount === 0) && <section className={styles.card}><h2>{messages[view].title}</h2><p>{messages[view].description}</p><div className={styles.links}><Link href="/tours">انتخاب سفر تازه ←</Link>
      {memberPanel ? <Link href={view === "unpaid" ? "/account?panel=installments" : "/account?panel=orders&filter=unpaid"}>{view === "unpaid" ? "مشاهدهٔ اقساط من" : "مشاهدهٔ پرداخت‌نشده‌ها"}</Link> : (<Link href={view === "unpaid" ? "/dashboard?section=installments" : "/dashboard?section=unpaid"}>{view === "unpaid" ? "مشاهدهٔ اقساط من" : "مشاهدهٔ پرداخت‌نشده‌ها"}</Link>)}</div></section>}
    {data?.summary && view !== "unpaid" && <section className={styles.card} aria-label="خلاصه وضعیت مالی"><h2>خلاصه وضعیت مالی حساب</h2><div className={styles.facts}><p>خرید با قرارداد پذیرفته‌شده<strong>{data.summary.purchases.toLocaleString("fa-IR")}</strong></p><p>ماندهٔ اقساط<strong>{money(data.summary.outstanding)}</strong></p><p>اقساط سررسیدگذشته<strong>{money(data.summary.overdue)}</strong></p><p>کل پرداخت تأییدشده<strong>{money(data.summary.paid)}</strong></p><p>رسید در انتظار بررسی<strong>{money(data.summary.pending_payments)}</strong></p><p>استرداد انجام‌شده<strong>{money(data.summary.refunded)}</strong></p><p>استرداد در انتظار تکمیل<strong>{money(data.summary.pending_refunds)}</strong></p></div><p className={styles.notice}>این خلاصه مربوط به کل حساب است. مانده فقط از پرداخت‌های تأییدشده محاسبه می‌شود؛ مبلغ سررسیدگذشته بخشی از همان مانده است.</p></section>}
    {cases?.map(item => {
      const cash = item.payment_mode === "cash";
      const modern = item.workflow === "checkout_v1";
      const active = activeInstallments(item);
      const gateway = item.gateway || data?.gateway;
      const uploadAllowed = !cash && (modern ? item.can_upload_guarantee === true : ["awaiting_guarantee", "correction", "guarantee_rejected"].includes(item.state));
      return <article className={styles.card} key={item.id} id={`case-${item.id}`}>
        <div className={styles.heading}><div><small>{item.code}</small><h2>{item.title}</h2></div><span>{item.state_label}</span></div>
        {modern && <PurchaseStages item={item} />}
        {item.booking_flow && item.request_id && <Link className={styles.primary} href={checkoutJourneyPath(item.request_id,checkoutJourneyStep(item))}>ادامهٔ خرید و دریافت اسناد سفر</Link>}
        <div className={styles.facts}><p>{typeof item.checkout_snapshot?.quote?.cash === "number" ? "قیمت نقدی خدمت" : "مبلغ مبنای قرارداد"}<strong>{money(typeof item.checkout_snapshot?.quote?.cash === "number" ? item.checkout_snapshot.quote.cash : item.total)}</strong></p><p>{cash ? "پرداخت کامل" : "پیش‌پرداخت"}<strong>{money(item.down_payment)}</strong></p><p>روش پرداخت<strong>{cash ? "نقدی · بدون سود" : `${item.months.toLocaleString("fa-IR")} قسط`}</strong></p><p>کل مبلغ پرداختی<strong>{money(item.total + item.fee)}</strong></p></div>
        <details><summary>شرایط پیشنهاد و قرارداد</summary><p className={styles.terms}>{item.terms}</p>{!cash && <><p>مبلغ چک ضمانت: {money(item.guarantee_amount)} · {item.original_required ? "دریافت اصل چک الزامی است." : "دریافت اصل چک الزامی نیست."}</p><p>{modern && !active ? "برآورد اولین سررسید" : "اولین سررسید"}: {dates(item.first_due)}</p>{modern && !active && <p>تاریخ قطعی قسط اول، یک ماه تقویمی پس از تأیید نهایی چک تعیین می‌شود.</p>}</>}</details>
        {item.travel_snapshot && <p className={styles.notice}>جزئیات توافق سفر: {item.travel_snapshot.scope && `${item.travel_snapshot.scope === "domestic" ? "داخلی" : "خارجی"} · `}{item.travel_snapshot.departure ? `رفت ${dates(item.travel_snapshot.departure.departure)}` : item.travel_date ? dates(item.travel_date) : "تاریخ در شرایط پرونده"}{item.travel_snapshot.hotel && ` · هتل ${item.travel_snapshot.hotel.title}`}{item.travel_snapshot.room && ` · اتاق ${item.travel_snapshot.room}`}{item.travel_snapshot.board && ` · خدمات ${item.travel_snapshot.board}`}</p>}
        <PurchaseDetails snapshot={item.checkout_snapshot?.service || item.travel_snapshot} request={item.checkout_snapshot?.request} />
        {item.guarantee_note && <p className={styles.notice}>نتیجه بررسی ضمانت: {item.guarantee_note}</p>}
        {modern && item.requires_confirmation && item.request_id && <section className={styles.waiting}><h3>پیشنهاد خرید آمادهٔ تأیید شماست</h3><p>ابتدا مبلغ پیش‌پرداخت، مدت اقساط و شرایط پیشنهادی کارشناس را مرور و تأیید کنید.</p><Link href={`/checkout/${item.request_id}`}>مرور شرایط و تأیید خرید ←</Link></section>}
        {modern && item.gateway?.status === "review" && <p className={styles.notice} role="status">نتیجهٔ تراکنش شما به بررسی مالی نیاز دارد. فعلاً پرداخت مجدد انجام ندهید و برای تعیین تکلیف با پشتیبانی در ارتباط باشید.</p>}
        {modern && item.gateway?.status === "pending" && item.stage === "deposit" && <p className={styles.notice} role="status">یک تلاش پرداخت در انتظار نتیجه است؛ هنوز مبلغی تأیید نشده. وضعیت را به‌روز کنید؛ ادامهٔ پرداخت از همین پرونده، تلاش معتبر قبلی را بازیابی می‌کند.</p>}
        {modern && item.gateway?.status === "failed" && item.stage === "deposit" && <p className={styles.notice}>پرداخت قبلی تأیید نشد و بدهی تغییر نکرده است. پس از بررسی نتیجه می‌توانید دوباره تلاش کنید.</p>}
        {item.demo && <p className={styles.demoNotice}><strong>پروندهٔ آزمایشی؛ بدون پرداخت واقعی</strong><br />مبالغ و برنامهٔ اقساط این پرونده برای بررسی روند هستند؛ صدور واقعی و استرداد وجه برای آن فعال نیست.</p>}
        {item.buyer && <p className={styles.notice}>خریدار و صاحب حساب: <strong>{item.buyer.name}</strong> · <bdi>{item.buyer.phone}</bdi></p>}
        {modern && item.stage === "deposit" && <section className={styles.depositBox} aria-labelledby={`deposit-${item.id}`}><div><span className={styles.stepBadge}>۱</span><h3 id={`deposit-${item.id}`}>{cash ? "پرداخت کامل خرید نقدی" : "واریز پیش‌پرداخت"}</h3>{item.passenger_submission?.can_edit_before_payment && item.passenger_submission.status === "missing" && item.request_id && <Link href={`/checkout/${item.request_id}/travelers`}>ابتدا مشخصات مسافران را تکمیل کنید ←</Link>}<p>{cash ? "کل مبلغ بدون سود پرداخت می‌شود؛ سپس مالی و عملیات خرید را بررسی می‌کنند. این خرید چک و اقساط ندارد." : "ابتدا پیش‌پرداخت را تکمیل کنید. مرحلهٔ چک فقط پس از تأیید تراکنش توسط سرور باز می‌شود."}</p></div><strong>{money(Math.max(0, item.down_payment - item.received))}</strong><p>وصول تأییدشده: {money(item.received)}</p>{gateway?.demo_available ? <form onSubmit={event => submit(event, item.id, "demo-deposit")}><label className={styles.checkbox}><input name="demo_accepted" type="checkbox" value="yes" required disabled={busy} />می‌دانم این پرداخت آزمایشی است و هیچ وجهی منتقل نمی‌شود.</label><button aria-busy={submitting(item.id, "demo-deposit")} disabled={busy || !item.can_pay_deposit}>{submitting(item.id, "demo-deposit") ? "در حال ثبت…" : cash ? "ثبت پرداخت کامل آزمایشی" : "ثبت پیش‌پرداخت آزمایشی و ادامه"}</button><p className={styles.notice}>مبلغ از همین پرونده ثبت می‌شود؛ سپس نتیجهٔ بررسی مالی را دنبال کنید.</p></form> : <><form onSubmit={event => submit(event, item.id, "gateway")}><button aria-busy={submitting(item.id, "gateway")} disabled={busy || !gateway?.available || !item.can_pay_deposit}>{submitting(item.id, "gateway") ? "در حال اتصال به درگاه…" : cash ? "پرداخت کامل خرید" : "ورود به درگاه و پرداخت پیش‌پرداخت"}</button></form><p className={styles.notice}>{gateway?.available ? "بازگشت از درگاه یا نمایش رسید به‌تنهایی تأیید پرداخت نیست؛ نتیجهٔ بررسی سرور در همین بخش به‌روز می‌شود." : gateway?.reason || "درگاه پرداخت هنوز متصل نشده است. سفارش شما محفوظ است؛ امکان پرداخت پس از اتصال درگاه فعال می‌شود."}</p></>}</section>}
        {!modern && ["awaiting_deposit", "deposit_review"].includes(item.state) && <section className={styles.step}><h3>۱. ثبت رسید پیش‌پرداخت</h3>{data?.bank.bank ? <p>بانک {data.bank.bank} · به نام {data.bank.holder}<br />شبا: <bdi>{data.bank.iban}</bdi><br />شماره حساب: <bdi>{data.bank.account}</bdi></p> : <p>برای دریافت اطلاعات حساب مقصد با کارشناس تماس بگیر؛ اطلاعات بانکی هنوز ثبت نشده است.</p>}<p>وصول تأییدشده: {money(item.received)}. ثبت تصویر رسید به معنی تأیید وصول نیست.</p><PaymentForm id={item.id} kind="deposit" submit={submit} busy={busy} pending={submitting(item.id, "payment", "deposit")} amount={Math.max(0, item.down_payment - item.received)} /></section>}
        {uploadAllowed && <section className={styles.step}><h3>۲. بارگذاری چک ضمانت</h3><p>پیش‌پرداخت تأیید شده است. تصویر خوانا و اطلاعات چک را ارسال کنید؛ بارگذاری به معنی تأیید چک نیست.</p><p>مبلغ لازم: {money(item.guarantee_amount)}</p><form className={styles.form} onSubmit={event => submit(event, item.id, "guarantee")}>
          {[["holder", "نام صاحب چک"], ["national_id", "کد ملی صاحب چک"], ["bank", "نام بانک"], ["sayad", "شناسه صیادی ۱۶ رقمی"], ["amount", "مبلغ چک به تومان"], ["due", "تاریخ چک"], ["beneficiary", "نام ذی‌نفع"]].map(([key, label]) => <label key={key}>{label}<input name={key} type={key === "amount" ? "number" : key === "due" ? "date" : "text"} defaultValue={key === "amount" ? item.guarantee_amount : ""} min={key === "amount" ? item.guarantee_amount : undefined} maxLength={key === "sayad" ? 16 : key === "national_id" ? 10 : 200} inputMode={["national_id", "sayad", "amount"].includes(key) ? "numeric" : undefined} required disabled={busy} /></label>)}<label>تصویر چک یا PDF<input type="file" name="file" required accept="image/png,image/jpeg,image/webp,application/pdf" disabled={busy} /><small>حداکثر ۸ مگابایت؛ JPG، PNG، WebP یا PDF.</small></label><button disabled={busy} aria-busy={submitting(item.id, "guarantee")}>{submitting(item.id, "guarantee") ? "در حال ارسال…" : "ارسال برای بررسی مالی"}</button></form></section>}
        {(modern && item.stage === "review" || !modern && item.state === "guarantee_review") && <section className={styles.waiting} role="status"><span className={styles.stepBadge}>۳</span><h3>{cash ? "پرداخت کامل؛ منتظر تأیید خرید" : "چک شما در انتظار بررسی کارشناس است"}</h3><p>{cash ? "کل مبلغ پرداخت شده است. تأمین سفر و تأیید مالی پیش از صدور بررسی می‌شوند؛ پرداخت دوباره لازم نیست." : "پیش‌پرداخت ثبت شده و مدارک به واحد مالی رسیده است. نتیجهٔ بررسی همین‌جا نمایش داده می‌شود."}</p>{item.original_required && <p>طبق شرایط پرونده، دریافت اصل چک نیز باید توسط کارشناس تأیید شود.</p>}<Link href="/contact">ارتباط با پشتیبانی</Link></section>}
        {!modern && item.state === "approved" && <section className={styles.step}><h3>۳. پذیرش قرارداد و ادامه رزرو</h3><p>پیش‌پرداخت و ضمانت توسط مالی تأیید شده است. شرایط بالا را مرور کن.</p><form onSubmit={event => submit(event, item.id, "accept")}><label className={styles.checkbox}><input type="checkbox" name="accepted" value="yes" required /> شرایط همین پرونده، مبلغ تعهد و برنامه اقساط را خواندم و می‌پذیرم.</label><button disabled={busy} aria-busy={submitting(item.id, "accept")}>{submitting(item.id, "accept") ? "در حال ثبت درخواست…" : "پذیرش قرارداد و درخواست رزرو"}</button></form></section>}
        {active && <section className={styles.step}><h3>برنامه اقساط</h3><p className={styles.success}>مراحل مالی خرید تکمیل و برنامهٔ اقساط فعال شده است. وضعیت صدور یا رزرو خدمت مستقل از وضعیت مالی پرونده است.</p>{item.installments.length > 0 && <><MonthlyInstallments plan={caseInstallmentPlan(item)} /><details><summary>جدول کامل اقساط و مبالغ پرداخت‌شده</summary><div className={styles.table}><table><thead><tr><th>قسط</th><th>سررسید</th><th>مبلغ</th><th>پرداخت‌شده</th><th>مانده</th></tr></thead><tbody>{item.installments.map(row => <tr key={row.number}><td>{row.number.toLocaleString("fa-IR")}</td><td>{dates(row.due)}</td><td>{money(row.amount)}</td><td>{money(row.paid)}</td><td>{money(Math.max(0, row.amount - row.paid))}</td></tr>)}</tbody></table></div></details>{!item.demo && item.installments.some(row => row.paid < row.amount) && <details><summary>ثبت رسید واریز قسط برای بررسی مالی</summary><p>پرداخت تأییدشده به ترتیب از قدیمی‌ترین سررسید تخصیص داده می‌شود.</p><PaymentForm id={item.id} kind="installment" submit={submit} busy={busy} pending={submitting(item.id, "payment", "installment")} amount={item.installments.find(row => row.paid < row.amount)!.amount - item.installments.find(row => row.paid < row.amount)!.paid} /></details>}</>}</section>}
        {item.state === "cancelled" && <p className={styles.notice}>این پرونده لغو شده است. وضعیت استرداد وجوه و سوابق پرداخت را از پشتیبانی و پیام‌های پرونده پیگیری کنید.</p>}
        {item.passenger_submission && <PassengerDetails id={item.id} state={item.state} bookingState={item.booking_state} data={item.passenger_submission} submit={submit} busy={busy} pending={submitting(item.id, "passengers")} />}
        {item.payments.length > 0 && <details><summary>سوابق پرداخت و بررسی رسیدها</summary>{item.payments.map(payment => <p key={payment.id}>{money(payment.amount)} · {({ pending: "در انتظار بررسی", approved: "وصول تأییدشده", rejected: "ردشده" } as Record<string, string>)[payment.status] || payment.status}{payment.note && ` — ${payment.note}`}</p>)}</details>}
        {item.files.length > 0 && <details><summary>مدارک پرونده</summary>{item.files.map(file => <p key={file.id}><a href={`/api/finance/files/${file.id}`}>{file.name}</a></p>)}</details>}
      </article>;
    })}
    {data && data.notifications.length > 0 && <section className={styles.card}><h2>پیام‌های پرونده</h2>{data.notifications.map((text, index) => <p className={styles.notice} key={index}>{text}</p>)}</section>}
  </div>;
}

function PurchaseStages({ item }: { item: FinanceCase }) {
  if(item.booking_flow)return <CheckoutSteps cash={item.payment_mode==="cash"} step={checkoutJourneyStep(item)}/>;
  if (item.payment_mode === "cash") {
    const current = item.stage === "deposit" ? 0 : item.stage === "review" ? 1 : item.stage === "paid" ? 2 : -1;
    return <ol tabIndex={0} className={styles.purchaseStages} aria-label="مراحل خرید نقدی">{["پرداخت کامل", "تأیید مالی و تأمین", "تسویه و صدور"].map((label, index) => <li key={label} aria-current={index === current ? "step" : undefined} data-complete={index < current}><span>{index < current ? "✓" : (index+1).toLocaleString("fa-IR")}</span>{label}</li>)}</ol>;
  }
  const current = ({ paid: 3, confirmation: -1, deposit: 0, guarantee: 1, review: 2, installments: 3, cancelled: -1, legacy: -1 })[item.stage || "legacy"];
  return <ol tabIndex={0} className={styles.purchaseStages} aria-label="مراحل مالی خرید">{["پیش‌پرداخت", "بارگذاری چک", "تأیید کارشناس", "اقساط فعال"].map((label, index) => <li key={label} aria-current={index === current ? "step" : undefined} data-complete={index < current}><span>{index < current ? "✓" : (index + 1).toLocaleString("fa-IR")}</span>{label}</li>)}</ol>;
}
function PaymentForm({ id, kind, submit, busy, pending, amount }: { id: string; kind: string; submit: (event: FormEvent<HTMLFormElement>, id: string, action: string) => Promise<void>; busy: boolean; pending: boolean; amount: number }) {
  return <form className={styles.form} onSubmit={event => submit(event, id, "payment")}><input type="hidden" name="kind" value={kind} /><label>مبلغ واریزشده به تومان<input name="amount" type="number" min="1" defaultValue={amount} required disabled={busy} /></label><label>شماره پیگیری بانکی<input name="reference" required minLength={4} disabled={busy} /></label><label>رسید واریز<input type="file" name="file" required accept="image/png,image/jpeg,image/webp,application/pdf" disabled={busy} /></label><label className={styles.checkbox}><input name="terms_accepted" type="checkbox" value="yes" required disabled={busy} /> شرایط پرونده و استرداد وجه را خواندم و می‌پذیرم.</label><button disabled={busy} aria-busy={pending}>{pending ? "در حال ثبت…" : "ثبت رسید برای بررسی مالی"}</button></form>;
}
