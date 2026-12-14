"use client";

import { useEffect, useState } from "react";
import { AvinaLeg } from "../../flights/avina-flight-card";
import { avinaOrderStatus, mapLeg, type AvinaOrder } from "@/lib/avina-order-view";

import Link from "next/link";
import styles from "../requests/requests.module.css";

export function AvinaOrders({ unpaid, onCount }: { unpaid: boolean; onCount: (count: number) => void }) {
  const [orders, setOrders] = useState<AvinaOrder[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/flights/avina/recent", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.detail || "دریافت سفارش‌های پرواز انجام نشد.");
        return body as AvinaOrder[];
      }).then(setOrders).catch((reason) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "دریافت سفارش‌های پرواز انجام نشد.");
      });
    return () => controller.abort();
  }, []);

  async function refresh(order: AvinaOrder) {
    if (busy) return;
    setBusy(order.id);
    setError("");
    try {

      const response = await fetch(`/api/flights/avina/${order.id}`, {
        method: "GET", cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail);
      setOrders(current => current?.map(item => item.id === order.id ? data as AvinaOrder : item) ?? null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "پاسخ پیگیری دریافت نشد.");
    } finally {
      setBusy("");
    }
  }

  const visible = orders?.filter(order => !unpaid || (order.paymentStatus !== "paid" && !["rejected", "CANCELLED"].includes(order.status)));
  const count = visible?.length;
  useEffect(() => { if (count !== undefined) onCount(count); }, [count, onCount]);
  return <>
    {error && <p role="alert">{error}</p>}
    {!error && !orders && <p className="load-label" role="status">در حال دریافت سفارش‌ها…</p>}

    {visible?.map(order => <article className={styles.card} key={order.id}>
      <h2>{order.route}</h2>
      {order.legs?.map((leg, index) => <AvinaLeg key={leg.offerId} leg={mapLeg(leg)} returning={index > 0} />)}
      <p>{avinaOrderStatus(order.status)} · {order.paymentStatus === "paid" ? "پرداخت تأیید شده" : "پرداخت تأیید نشده"}</p>
      {order.contractNumber && <p>شمارهٔ پیگیری آوینا <bdi>{order.contractNumber}</bdi></p>}
      <div className={styles.flightActions}>
        {order.paymentStatus !== "paid" && !["CANCELLED", "rejected"].includes(order.status) && <Link href={`/dashboard/orders/flight/${order.id}`}>ادامهٔ خرید</Link>}
        <button type="button" disabled={Boolean(busy)} aria-busy={busy === order.id} onClick={() => void refresh(order)}>{busy === order.id ? "در حال پیگیری…" : "به‌روزرسانی وضعیت"}</button>
      </div>
    </article>)}
  </>;
}
