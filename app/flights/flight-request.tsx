"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { passengerTotal, passengerQuery, validPassengers, type FlightPassengers } from "@/lib/flight-passengers";
import { FlightPassengerCounters } from "./flight-passenger-picker";
import { flightDate, flightMoney, type FlightOffer } from "@/lib/flights";
import { FlightDialog } from "./flight-dialog";
import styles from "./flights.module.css";

export function FlightRequest({ offer, passengers, onClose }: { offer: FlightOffer; passengers: FlightPassengers; onClose: () => void }) {
  const maximum = offer.availability === "available" && offer.capacity ? Math.min(9, offer.capacity) : 9;
  const [group, setGroup] = useState(passengers);
  const count = passengerTotal(group);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return <FlightDialog title={`${offer.origin} به ${offer.destination}`} eyebrow="انتخاب پرواز" onClose={onClose}>
    <p>{offer.outbound.airline} · {flightDate(offer.outbound.date)} · <bdi>{offer.outbound.time}</bdi></p>
    <div className={styles.chooseCount}><strong>چند نفر همراهت هستند؟</strong><p>برای هر نفر، در قدم بعد فرم جداگانه‌ای می‌بینی.</p></div>
    <FlightPassengerCounters value={group} maxSeats={maximum} onChange={setGroup} />
    <div className={styles.requestSummary} aria-live="polite"><span>مبلغ هر مسافر<strong>{flightMoney(offer.price, offer.currency)}</strong></span><span>پیش‌پرداخت برای {count.toLocaleString("fa-IR")} نفر<strong>{flightMoney(offer.downPayment * count, offer.currency)}</strong></span><span>۱۲ قسط، مبلغ هر قسط مجموع مسافران<strong>{flightMoney(offer.monthly * count, offer.currency)}</strong></span><span>جمع کل {count.toLocaleString("fa-IR")} مسافر<strong>{flightMoney(offer.price * count, offer.currency)}</strong></span></div>
    <button className={styles.primary} disabled={busy || !validPassengers(group, maximum)} onClick={() => { setBusy(true); router.push(`/flights/${encodeURIComponent(offer.id)}/passengers?${passengerQuery(group)}`); }}>{busy ? "در حال بازکردن فرم…" : "ادامه و تکمیل اطلاعات مسافران ←"}</button>
  </FlightDialog>;
}
