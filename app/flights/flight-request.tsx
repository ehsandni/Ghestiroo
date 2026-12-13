"use client";
import { PaymentEstimate } from "@/components/payment-choice";

import { useState } from "react";
import { PurchaseButton } from "@/app/account/purchase-button";
import { passengerTotal, passengerQuery, validPassengers, type FlightPassengers } from "@/lib/flight-passengers";
import { FlightPassengerCounters } from "./flight-passenger-picker";
import { flightDate, flightMoney, type FlightOffer } from "@/lib/flights";
import { FlightDialog } from "./flight-dialog";
import styles from "./flights.module.css";

export function FlightRequest({ offer, passengers, onClose }: { offer: FlightOffer; passengers: FlightPassengers; onClose: () => void }) {
  const maximum = offer.availability === "available" && offer.capacity ? Math.min(9, offer.capacity) : 9;
  const [group, setGroup] = useState(passengers);
  const count = passengerTotal(group);
  return <FlightDialog title={`${offer.origin} به ${offer.destination}`} eyebrow="انتخاب پرواز" onClose={onClose}>
    <p>{offer.outbound.airline} · {flightDate(offer.outbound.date)} · <bdi>{offer.outbound.time}</bdi></p>
    <div className={styles.chooseCount}><strong>چند نفر همراهت هستند؟</strong><p>برای هر نفر، در قدم بعد فرم جداگانه‌ای می‌بینی.</p></div>
    <FlightPassengerCounters value={group} maxSeats={maximum} onChange={setGroup} />
    <PaymentEstimate fixed={{total:offer.price * count,down:offer.downPayment * count,monthly:offer.monthly * count}} cash={offer.cashPrice ? offer.cashPrice * count : undefined} interestBps={offer.interestBps} currency={offer.currency} months={offer.months} />
    <PurchaseButton sessionOnly className={styles.primary} disabled={!validPassengers(group, maximum)}
      href={`/flights/${encodeURIComponent(offer.id)}/passengers?${passengerQuery(group)}&months=${offer.months}`}>
      ادامه و تکمیل اطلاعات مسافران ←
    </PurchaseButton>
  </FlightDialog>;
}
