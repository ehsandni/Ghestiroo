"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PassengerDetails } from "@/app/dashboard/requests/passenger-details";
import type { FinanceCase } from "@/app/dashboard/requests/finance-model";
import { createSubmissionKey } from "@/lib/submission-key";
import styles from "../checkout.module.css";

const money = (n: number) => `${n.toLocaleString("fa-IR")} تومان`;
export function TravelersCheckout({ requestId }: { requestId: string }) {
  const [item, setItem] = useState<FinanceCase | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true);
  const inFlight = useRef(false), key = useRef("");
  const router = useRouter();
  const load = useCallback(async () => {
    const response = await fetch("/api/finance/cases", { cache: "no-store", signal: AbortSignal.timeout(30_000) });
    const data = await response.json();
    if (!response.ok) { setItem(null); throw new Error(data.detail || "دریافت خرید انجام نشد."); }
    const row = data.cases.find((c: FinanceCase) => c.request_id === requestId);
    if (!row) { setItem(null); throw new Error("ابتدا شرایط خرید را تأیید کنید."); }
    setItem(row);
  }, [requestId]);
  useEffect(() => { void load().catch(e => setError(e.message)).finally(() => setLoading(false)); }, [load]);
  async function submit(event: FormEvent<HTMLFormElement>, id: string, action: string) {
    event.preventDefault(); if (inFlight.current) return;
    const body = new FormData(event.currentTarget);
    inFlight.current = true; setBusy(true); setError("");
    if (action === "gateway") { key.current ||= createSubmissionKey(); body.set("submission_key", key.current); }
    try {
      const response = await fetch(`/api/finance/cases/${id}/${action}`, { method: "POST", body, signal: AbortSignal.timeout(30_000) });
      const result = await response.json();
      if (!response.ok) { setItem(null); throw new Error(result.detail || "ثبت اطلاعات انجام نشد."); }
      if (action === "gateway") {
        const url = new URL(result.redirect_url);
        if (url.protocol !== "https:" || url.username || url.password) throw new Error("آدرس معتبر درگاه دریافت نشد.");
        window.location.assign(url.href); return;
      }
      await load();
      if (action === "demo-deposit") router.push(`/dashboard/requests#case-${id}`);
    } catch (e) { setError(e instanceof Error ? e.message : "ارتباط کامل نشد؛ دوباره تلاش کنید."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  const cash = item?.payment_mode === "cash";
  const people = item?.passenger_submission;
  const ready = people && !["missing", "correction"].includes(people.status);
  return <div className={styles.page}>
    <nav className={styles.breadcrumb}><Link href={`/checkout/${requestId}`}>شرایط خرید</Link><span>/</span><span>مسافران و پرداخت</span></nav>
    <header className={styles.header}><h1>{ready ? (cash ? "پرداخت کامل سفر" : "پیش‌پرداخت سفر") : "مشخصات مسافران"}</h1><p>مشخصات اشخاصی را بنویس که سفر برای آن‌ها خریداری می‌شود؛ لازم نیست صاحب حساب مسافر باشد.</p></header>
    <ol className={styles.steps} aria-label="مراحل تکمیل خرید">{["تأیید ظرفیت", "انتخاب پرداخت", "مشخصات مسافران", cash ? "پرداخت کامل و بررسی" : "پیش‌پرداخت و بررسی"].map((label,i) => <li key={label} aria-current={i === (ready ? 3 : 2) ? "step" : undefined}><span>{(i+1).toLocaleString("fa-IR")}</span>{label}</li>)}</ol>
    {error && <div role="alert" className={styles.error}><p>{error}</p><button onClick={() => void load().catch(e=>setError(e.message))}>دریافت دوباره</button></div>}
    {loading && <p role="status">در حال دریافت خرید…</p>}
    {item && <div className={styles.layout}><section className={styles.card}><h2>{item.title}</h2>{people && <PassengerDetails id={item.id} state={item.state} bookingState={item.booking_state} data={people} busy={busy} submit={submit} />}</section>
      <aside className={`${styles.card} ${styles.summary}`}><h2>خلاصه پرداخت</h2><dl><div><dt>{cash ? "پرداخت کامل" : "پیش‌پرداخت"}</dt><dd>{money(item.down_payment)}</dd></div>{!cash && <div><dt>{item.months.toLocaleString("fa-IR")} قسط ماهانه</dt><dd>{money((item.total-item.down_payment)/item.months)}</dd></div>}<div><dt>جمع کل</dt><dd>{money(item.total)}</dd></div></dl>
        {!ready ? <p className={styles.notice}>ابتدا اطلاعات و مدارک همه مسافران را ثبت کنید تا پرداخت باز شود.</p> : item.stage === "deposit" ? <><p className={styles.notice}>{cash ? "پس از پرداخت کامل، تأمین سفر و مالی خرید را بررسی می‌کنند. این خرید سود، چک و اقساط ندارد." : "پس از پرداخت، بررسی نهایی تأمین سفر و چک ضمانت در پنل انجام می‌شود. پرداخت به‌تنهایی صدور بلیط نیست."}</p>
          {item.gateway?.demo_available ? <form onSubmit={e=>submit(e,item.id,"demo-deposit")}><label className={styles.accept}><input type="checkbox" required name="demo_accepted" value="yes" />می‌دانم پرداخت آزمایشی است و وجهی منتقل نمی‌شود.</label><button className={styles.primary} disabled={busy || !item.can_pay_deposit}>{busy ? "در حال ثبت…" : cash ? "ثبت پرداخت کامل آزمایشی" : "ثبت پیش‌پرداخت آزمایشی"}</button></form> : <form onSubmit={e=>submit(e,item.id,"gateway")}><button className={styles.primary} disabled={busy || !item.gateway?.available || !item.can_pay_deposit}>{cash ? "پرداخت کامل" : "پرداخت پیش‌پرداخت"}</button>{!item.gateway?.available && <p>{item.gateway?.reason}</p>}</form>}</> : <p>پرداخت ثبت شده است. ادامه بررسی و اسناد در حساب شما نمایش داده می‌شود.</p>}
        <Link href={`/dashboard/requests#case-${item.id}`}>پیگیری خرید و اسناد سفر ←</Link>
      </aside></div>}
  </div>;
}
