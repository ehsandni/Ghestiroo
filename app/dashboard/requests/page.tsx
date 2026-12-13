import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { tourApplicationsEnabled } from "@/lib/avina-tour-application-server";
import { purchaseAccountHref } from "@/lib/purchase-return";
import { FinanceRequests } from "./requests";
import { JourneyRequests } from "./journey-requests";
import styles from "./requests.module.css";

export const metadata: Metadata = { title: "پرونده‌های خرید اقساطی من", robots: { index: false, follow: false } };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  const query = await searchParams;
  const value = (key: string) => typeof query[key] === "string" ? query[key] as string : "";
  const selection = /^[a-f0-9]{32}$/.test(value("catalog_id")) && ["visas", "tours", "hotels", "tickets"].includes(value("catalog_kind"))
    ? { id: value("catalog_id"), kind: value("catalog_kind"), title: value("title").slice(0, 200), service: ["visa", "tour", "hotel", "flight", "train", "bus"].includes(value("service")) ? value("service") : "other" } : undefined;
  if (!user) {
    const params = new URLSearchParams();
    for (const key of ["catalog_id", "catalog_kind", "service", "title"]) if (value(key)) params.set(key, value(key));
    const path = selection ? `/dashboard/requests?${params}#new-request` : "/dashboard/requests";
    redirect(`/login?next=${encodeURIComponent(selection ? purchaseAccountHref(path) : path)}`);
  }
  return <div className={styles.page}><Link href="/dashboard">بازگشت به حساب من ←</Link><h1>پرونده‌های خرید اقساطی من</h1><p>درخواست سفر، پاسخ کارشناس، پیش‌پرداخت، ضمانت و مدارک مسافران را اینجا پیگیری کن.</p>
    {tourApplicationsEnabled() && <Link href="/dashboard/avina-tours">درخواست‌های تور آوینا</Link>}
    <JourneyRequests key={selection?.id || "general"} selection={selection} /><details className={styles.identity}><summary>شناسهٔ اتصال حساب من به پرونده</summary><p>این شناسه را برای اتصال پرونده به کارشناس فروش بده.</p><code>{user.id}</code></details><FinanceRequests /></div>;
}
