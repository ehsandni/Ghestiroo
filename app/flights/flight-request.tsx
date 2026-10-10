"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { checkPurchaseEligibility } from "@/app/account/actions";
import { flightDate, flightMoney, type FlightOffer } from "@/lib/flights";
import styles from "./flights.module.css";

export function FlightRequest({ offer, travelers, onClose }: { offer: FlightOffer; travelers: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), pending = useRef(false), submissionKey = useRef("");
  const titleId = useId();
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [accountNeeded, setAccountNeeded] = useState(false), [sent, setSent] = useState(false);
  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); trigger?.focus({ preventScroll: true }); };
  }, []);
  async function send() {
    if (pending.current || sent) return;
    pending.current = true; setBusy(true); setError(""); setAccountNeeded(false);
    try {
      const eligibility = await checkPurchaseEligibility();
      if (eligibility.status === "error") throw new Error(eligibility.message);
      if (eligibility.status !== "ready") { setAccountNeeded(true); return; }
      submissionKey.current ||= crypto.randomUUID();
      const body = new FormData();
      const description = [`درخواست بررسی پرواز ${offer.title}`, `شناسه پرواز: ${offer.id}`, `${offer.origin} (${offer.originCode}) به ${offer.destination} (${offer.destinationCode})`,
        `رفت: ${offer.outbound.date} ${offer.outbound.time}، ${offer.outbound.airline} ${offer.outbound.number}`,
        offer.inbound ? `برگشت: ${offer.inbound.date} ${offer.inbound.time}، ${offer.inbound.airline} ${offer.inbound.number}` : "یک‌طرفه",
        `تعداد مسافر: ${travelers}`, `قیمت مشاهده‌شده هر نفر: ${flightMoney(offer.price, offer.currency)}`,
        `پیش‌پرداخت هر نفر: ${flightMoney(offer.downPayment, offer.currency)}؛ ۱۲ قسط، هر قسط ${flightMoney(offer.monthly, offer.currency)}`].join("\n");
      for (const [key, value] of Object.entries({ submission_key: submissionKey.current, kind: "travel", service: "flight", title: `پرواز ${offer.origin} به ${offer.destination}`.slice(0, 240), destination: offer.destination.slice(0, 160), travel_date: offer.outbound.date, travelers: String(travelers), body: description.slice(0, 5000) })) body.set(key, value);
      const response = await fetch("/api/finance/requests", { method: "POST", body, signal: AbortSignal.timeout(35_000) });
      if (response.status === 401) { setAccountNeeded(true); return; }
      if (!response.ok) throw new Error("ثبت درخواست انجام نشد. دوباره تلاش کن.");
      setSent(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "ارتباط برقرار نشد. دوباره تلاش کن."); }
    finally { pending.current = false; setBusy(false); }
  }
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClose={onClose} onCancel={event => { if (pending.current) event.preventDefault(); }}>
    <button className={styles.close} type="button" aria-label="بستن انتخاب پرواز" onClick={onClose} disabled={busy}>×</button><span className={styles.eyebrow}>انتخاب پرواز</span><h2 id={titleId}>{offer.origin} به {offer.destination}</h2>
    <p>{offer.outbound.airline} · {flightDate(offer.outbound.date)} · <bdi>{offer.outbound.time}</bdi></p>{offer.inbound && <p>برگشت: {flightDate(offer.inbound.date)} · <bdi>{offer.inbound.time}</bdi></p>}
    <div className={styles.requestSummary}><span>قیمت برای هر نفر<strong>{flightMoney(offer.price, offer.currency)}</strong></span><span>پیش‌پرداخت هر نفر<strong>{flightMoney(offer.downPayment, offer.currency)}</strong></span><span>۱۲ قسط، هر قسط برای هر نفر<strong>{flightMoney(offer.monthly, offer.currency)}</strong></span><span>تعداد مسافر<strong>{travelers.toLocaleString("fa-IR")} نفر</strong></span></div>
    <p className={styles.muted}>درخواستت برای بررسی ظرفیت و هماهنگی سفر به کارشناس ارسال می‌شود.</p>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {accountNeeded ? <div role="status"><p>برای ثبت درخواست، وارد حساب شو و اطلاعات پروفایلت را کامل کن.</p><Link className={styles.primary} href="/account?returnTo=%2Fflights">ورود و تکمیل اطلاعات</Link></div> : sent ? <div role="status"><p>درخواست پرواز ثبت شد.</p><Link className={styles.primary} href="/dashboard/requests">پیگیری درخواست در حساب من</Link></div> : <button className={styles.primary} onClick={send} disabled={busy} aria-busy={busy}>{busy ? "در حال بررسی و ثبت…" : "ثبت درخواست این پرواز"}</button>}
  </dialog>;
}
