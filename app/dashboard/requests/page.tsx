import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { tourApplicationsEnabled } from "@/lib/avina-tour-application-server";
import { FinanceRequests } from "./requests";
import { JourneyRequests } from "./journey-requests";
import styles from "./requests.module.css";

export const metadata: Metadata = { title: "پرونده‌های خرید اقساطی من", robots: { index: false, follow: false } };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const value = (key: string) => typeof query[key] === "string" ? query[key] as string : "";
  const selection = /^[a-f0-9]{32}$/.test(value("catalog_id")) && ["visas", "tours", "hotels", "tickets"].includes(value("catalog_kind"))
    ? { id: value("catalog_id"), kind: value("catalog_kind"), title: value("title").slice(0, 200), service: ["visa", "tour", "hotel", "flight", "train", "bus"].includes(value("service")) ? value("service") : "other" } : undefined;
  return <div className={styles.page}><Link href="/dashboard">بازگشت به حساب من ←</Link><h1>پرونده‌های خرید اقساطی من</h1><p>درخواست سفر، پاسخ کارشناس، پیش‌پرداخت، ضمانت و مدارک مسافران را اینجا پیگیری کن.</p>
    {process.env.AVINA_FLIGHT_ORDERS_ENABLED === "true" && <Link href="/dashboard/avina-flights">سفارش‌های پرواز آوینا</Link>}
    {tourApplicationsEnabled() && <Link href="/dashboard/avina-tours">درخواست‌های تور آوینا</Link>}
    <JourneyRequests key={selection?.id || "general"} selection={selection} /><details className={styles.identity}><summary>شناسهٔ اتصال حساب من به پرونده</summary><p>این شناسه را برای اتصال پرونده به کارشناس فروش بده.</p><code>{user.id}</code></details><FinanceRequests /></div>;
}
