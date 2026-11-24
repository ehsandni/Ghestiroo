import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { tourApplicationStatus, type TourApplication } from "@/lib/avina-tour-application";
import { tourApplicationRequest, tourApplicationsEnabled } from "@/lib/avina-tour-application-server";
import styles from "../dashboard.module.css";

export const metadata: Metadata = { title: "درخواست‌های تور آوینا", robots: { index: false, follow: false } };

export default async function Page() {
  if (!tourApplicationsEnabled()) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Fdashboard%2Favina-tours");
  const response = await tourApplicationRequest(user.id, "").catch(() => null);
  const items = response?.ok ? await response.json() as TourApplication[] : null;
  return <div className={styles.page}>
    <Link href="/dashboard/requests">بازگشت به پرونده‌های خرید</Link><h1>درخواست‌های تور آوینا</h1>
    {items === null ? <p role="alert">فهرست درخواست‌ها در دسترس نیست.</p> : !items.length ? <p>درخواستی برای این حساب ثبت نشده است.</p> :
      <ul>{items.map(item => <li key={item.id}><h2><Link href={`/dashboard/avina-tours/${item.id}`}>{item.quote.title}</Link></h2>
        <p>{tourApplicationStatus(item.status)}</p></li>)}</ul>}
  </div>;
}
