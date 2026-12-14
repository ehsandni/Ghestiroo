"use client";

import { useCallback, useEffect, useState } from "react";
import { avinaOrderStatus, type AvinaOrder } from "@/lib/avina-order-view";
import styles from "../../../requests/requests.module.css";

export function FlightPurchase({ id }: { id: string }) {
  const [order, setOrder] = useState<AvinaOrder | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async (resume: boolean, signal?: AbortSignal) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/flights/avina/" + encodeURIComponent(id) + (resume ? "/resume" : ""), {
        method: resume ? "POST" : "GET", cache: "no-store", signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "دریافت سفارش انجام نشد.");
      if (!signal?.aborted) setOrder(data);
    } catch (reason) {
      if (!signal?.aborted) setError(reason instanceof Error ? reason.message : "دریافت سفارش انجام نشد.");
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, [id]);
  useEffect(() => {
    const controller = new AbortController();
    void load(false, controller.signal);
    return () => controller.abort();
  }, [load]);
  return <section className={styles.card}>
    {order && <><h2>{order.route}</h2><p>{avinaOrderStatus(order.status)}</p>
      {order.contractNumber && <p>شمارهٔ پیگیری {order.contractNumber}</p>}
      {order.paymentStatus === "paid" ? <p>پرداخت تکمیل شده است.</p> :
        !["pending", "CANCELLED", "rejected"].includes(order.status) && <p>در انتظار اتصال درگاه پرداخت. سفارش شما ثبت شده است.</p>}</>}
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={busy} aria-busy={busy} onClick={() => void load(order?.status === "pending")}>
      {busy ? "در حال ارتباط…" : order?.status === "pending" ? "تکمیل ثبت همین سفارش" : "بررسی وضعیت سفارش"}
    </button>
  </section>;
}
