"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { usePurchaseGuard } from "@/components/purchase-guard";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PaymentModeChoice, type PaymentMode } from "@/components/payment-mode-choice";
import { checkoutPath } from "@/lib/checkout-path";
import { createSubmissionKey } from "@/lib/submission-key";
import styles from "./requests.module.css";
import { PassengerList } from "./passenger-list";

type Message = { id: string; author: string; author_kind: string; body: string; created_at: string };
type TravelRequest = { id: string; title: string; kind: string; status_label: string; destination: string; travel_date: string; travelers: number; case_id: string | null; messages: Message[]; passengers?: Record<string, string>[] };

export function JourneyRequests({ selection }: { selection?: { id: string; kind: string; title: string; service: string } }) {
  const router = useRouter();
  const [paymentMode,setPaymentMode]=useState<PaymentMode>("installments");
  const [kind,setKind]=useState("travel");
  const { run, show, pending: checking } = usePurchaseGuard();
  const [requests, setRequests] = useState<TravelRequest[] | null>(null);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sendingTo, setSendingTo] = useState<string>();
  const submissionKey = useRef<string | null>(null);
  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch("/api/finance/requests", { cache: "no-store", signal: AbortSignal.timeout(30000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "دریافت درخواست‌ها انجام نشد.");
      setRequests(data.requests); setError("");
    } catch (e) { setError(e instanceof Error && e.name !== "TimeoutError" ? e.message : "دریافت درخواست‌ها انجام نشد."); }
    finally { setRefreshing(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  async function send(event: FormEvent<HTMLFormElement>, requestId?: string) {
    event.preventDefault(); if (busy) return;
    const form = event.currentTarget, body = new FormData(form);
    const sendRequest = () => sendEligible(form, body, requestId);
    if (!requestId && body.get("kind") !== "support") await run(sendRequest, { returnTo: `${window.location.pathname}${window.location.search}#new-request` });
    else await sendRequest();
  }
  async function sendEligible(form: HTMLFormElement, body: FormData, requestId?: string) {
    setSendingTo(requestId); setBusy(true); setError(""); setNotice("");
    try {
      if (!requestId) { submissionKey.current ||= createSubmissionKey(); body.set("submission_key", submissionKey.current); }
      const response = await fetch(requestId ? `/api/finance/requests/${requestId}/message` : "/api/finance/requests", { method: "POST", body });
      const result = await response.json();
      if (response.status === 401) show({ status: "unauthenticated" });
      else if (result.code === "PROFILE_REQUIRED") show({ status: "incomplete", missing: [] });
      if (!response.ok) throw new Error(result.detail || "پیام ثبت نشد.");
      if (!requestId && body.get("kind") !== "support") {
        router.push(checkoutPath(result.id,paymentMode));
      }
      form.reset(); if (!requestId) submissionKey.current = null;
      setNotice("درخواست شما ثبت شد؛ پاسخ کارشناس را در همین بخش می‌بینید."); await reload();
    } catch (e) { setError(e instanceof Error ? e.message : "پیام ثبت نشد."); }
    finally { setBusy(false); }
  }
  return <section aria-label="درخواست سفر و گفتگو با کارشناس">
    <details className={styles.card} id="new-request" open={selection ? true : undefined}><summary>ثبت درخواست سفر یا پیام پشتیبانی</summary><p>مقصد و نیازت را بنویس. کارشناس شرایط را بررسی می‌کند و پیشنهاد خرید را به حسابت می‌فرستد.</p>
      {selection && <p className={styles.notice}>خدمت انتخاب‌شده: {selection.title} · <Link href="/dashboard/requests#new-request">ثبت درخواست دیگری</Link></p>}
      {kind==="travel"&&<PaymentModeChoice value={paymentMode} onChange={setPaymentMode} disabled={busy || checking}/>}
      <form className={styles.form} onSubmit={event => send(event)}>
        {selection && <><input type="hidden" name="catalog_id" value={selection.id} /><input type="hidden" name="catalog_kind" value={selection.kind} /><input type="hidden" name="service" value={selection.service} /></>}
        <label>نوع درخواست<select name="kind" value={kind} onChange={e=>setKind(e.target.value)}><option value="travel">درخواست سفر</option>{!selection && <option value="support">پشتیبانی و پیگیری</option>}</select></label>
        <label>خدمت<select name="service" defaultValue={selection?.service || "tour"} disabled={Boolean(selection)}>{[["tour","تور"],["hotel","هتل"],["flight","هواپیما"],["train","قطار"],["bus","اتوبوس"],["visa","ویزا"],["other","سایر"]].map(([value,label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        <label>موضوع<input name="title" required maxLength={240} defaultValue={selection?.title ? `درخواست ${selection.title}` : ""} placeholder="مثلاً تور خانوادگی استانبول" /></label><label>مقصد<input name="destination" maxLength={160} /></label>
        <label>تاریخ پیشنهادی سفر<input type="date" name="travel_date" /></label><label>تعداد مسافران<input name="travelers" type="number" min="1" max="20" defaultValue="1" required /></label>
        <label>بودجه کل تقریبی به تومان (اختیاری)<input name="budget" type="number" min="0" /></label><label className={styles.fullWidth}>توضیحات<textarea name="body" rows={4} required maxLength={5000} defaultValue={selection?.title ? `درخواست بررسی شرایط خرید ${selection.title}` : ""} placeholder="زمان سفر، مقصد، شرایط موردنظر یا شماره پرونده‌ات را بنویس." /></label>
        <button disabled={busy || checking} aria-busy={busy && !sendingTo}>{busy && !sendingTo ? "در حال ثبت درخواست…" : "ثبت درخواست در پنل"}</button>
      </form>
    </details>
    <div aria-live="polite">{error && <p role="alert" className={styles.error}>{error} <button onClick={reload} disabled={busy || refreshing}>تلاش دوباره</button></p>}{notice && <p className={styles.success}>{notice}</p>}</div>
    {refreshing && !requests && <p className="load-label" role="status">در حال دریافت درخواست‌ها…</p>}
    {requests && requests.length > 0 && <div className={styles.heading}><h2>درخواست‌ها و گفت‌وگوهای من</h2><button onClick={reload} disabled={busy || refreshing} aria-busy={refreshing}>{refreshing ? "در حال دریافت پاسخ‌ها…" : "دریافت پاسخ‌های جدید"}</button></div>}
    {requests?.map(item => <details className={styles.card} key={item.id} id={`request-${item.id}`}><summary>{item.title} · {item.status_label}</summary>
      <p>{item.destination}{item.travel_date && ` · ${new Date(item.travel_date).toLocaleDateString("fa-IR")}`} · {item.travelers.toLocaleString("fa-IR")} مسافر</p>
      {item.kind === "travel" && <p><Link href={checkoutPath(item.id)}>بررسی پیشنهاد و ادامهٔ خرید</Link></p>}
      {item.case_id && <p><Link href={`/dashboard/requests#case-${item.case_id}`}>مشاهده پرونده خرید</Link></p>}
      {!!item.passengers?.length && <section><h3>مسافران ثبت‌شدهٔ این درخواست</h3><p>مشخصات اولیه؛ تأیید مدارک و صدور هنوز جداگانه انجام می‌شود.</p><PassengerList passengers={item.passengers} /></section>}
      <div className={styles.conversation} aria-label={`گفت‌وگوی ${item.title}`}>{item.messages.map(message => <article className={message.author_kind === "customer" ? styles.customerMessage : styles.staffMessage} key={message.id}><strong>{message.author_kind === "customer" ? "شما" : message.author}</strong><p className={styles.terms}>{message.body}</p><time>{new Date(message.created_at).toLocaleString("fa-IR")}</time></article>)}</div>
      <form className={styles.form} onSubmit={event => send(event, item.id)}><label className={styles.fullWidth}>پاسخ شما<textarea name="body" rows={3} required maxLength={5000} /></label><button disabled={busy} aria-busy={busy && sendingTo === item.id}>{busy && sendingTo === item.id ? "در حال ارسال پاسخ…" : "ارسال پاسخ به کارشناس"}</button></form>
    </details>)}
  </section>;
}
