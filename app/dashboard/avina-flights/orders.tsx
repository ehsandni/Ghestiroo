"use client";

import { useEffect, useState } from "react";
import { avinaOrderStatus, type AvinaOrder } from "@/lib/avina-order-view";

export function AvinaOrders() {
  const [orders, setOrders] = useState<AvinaOrder[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/flights/avina/recent", { signal: controller.signal, cache: "no-store" })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<AvinaOrder[]>;
      }).then(setOrders).catch(() => {
        if (!controller.signal.aborted) setError("دریافت سفارش‌های پرواز انجام نشد.");
      });
    return () => controller.abort();
  }, []);

  async function refresh(order: AvinaOrder) {
    if (busy) return;
    setBusy(order.id);
    setError("");
    try {
      const resume = order.status === "pending";
      const response = await fetch(`/api/flights/avina/${order.id}${resume ? "/resume" : ""}`, {
        method: resume ? "POST" : "GET", cache: "no-store",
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

  return <>
    {error && <p role="alert">{error}</p>}
    {!error && !orders && <p role="status">در حال دریافت سفارش‌ها…</p>}
    {orders?.length === 0 && <p>سفارش پرواز آوینا برای این حساب ثبت نشده است.</p>}
    {!!orders?.length && <ul>{orders.map(order => <li key={order.id}>
      <h2>{order.route}</h2>
      <p>{avinaOrderStatus(order.status)} · {order.paymentStatus === "paid" ? "پرداخت تأیید شده" : "پرداخت تأیید نشده"}</p>
      {order.contractNumber && <p>شمارهٔ پیگیری آوینا <bdi>{order.contractNumber}</bdi></p>}
      <button type="button" disabled={Boolean(busy)} onClick={() => void refresh(order)}>{order.status === "pending" ? "ادامهٔ همین سفارش" : "به‌روزرسانی وضعیت"}</button>
    </li>)}</ul>}
  </>;
}
