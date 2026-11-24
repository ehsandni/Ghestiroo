import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { tourAmount, tourApplicationPattern, tourApplicationStatus, tourApplicationPayment, type TourApplication } from "@/lib/avina-tour-application";
import { tourApplicationRequest, tourApplicationsEnabled } from "@/lib/avina-tour-application-server";
import { persianDate } from "@/app/tours/tour-model";
import styles from "@/app/flights/[id]/passengers/passengers.module.css";

export const metadata: Metadata = { title: "پیش‌فاکتور تور آوینا", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!tourApplicationsEnabled() || !tourApplicationPattern.test(id)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/dashboard/avina-tours/${id}`)}`);
  const response = await tourApplicationRequest(user.id, `/${id}`).catch(() => null);
  if (response?.status === 404) notFound();
  if (!response?.ok) return <section className={styles.page}><p role="alert">دریافت درخواست کامل نشد.</p><Link href="/dashboard/avina-tours">همهٔ درخواست‌ها</Link></section>;
  const item = await response.json() as TourApplication;
  return <div className={styles.page}>
    <Link className={styles.back} href="/dashboard/avina-tours">همهٔ درخواست‌های تور</Link>
    <header className={styles.heading}><p>پیش‌فاکتور تور</p><h1>{item.quote.title}</h1>
      <p>{item.quote.origin} به {item.quote.destination} · {persianDate(item.quote.startsOn)} تا {persianDate(item.quote.endsOn)}</p></header>
    <section className={styles.success} aria-label="جزئیات درخواست">
      <h2>{tourApplicationStatus(item)}</h2>
      <p>شناسهٔ درخواست سایت <bdi>{item.id}</bdi></p>
      {item.contractNumber && <p>شمارهٔ قرارداد <bdi>{item.contractNumber}</bdi></p>}
      <p>{item.quote.passengerCount.toLocaleString("fa-IR")} مسافر · {item.quote.roomCount.toLocaleString("fa-IR")} اتاق</p>
      <ul>{item.quote.rooms.map((room, index) => <li key={`${room.id}-${index}`}>{room.hotel} · {room.room}</li>)}</ul>
      <p><strong>مبلغ برآوردشده</strong> {item.quote.totals.map(tourAmount).join(" + ")}</p>
      {item.status !== "expired" && <>
        <h3>در انتظار اتصال درگاه پرداخت</h3><p>{tourApplicationPayment}</p>
        <button className={styles.primary} type="button" disabled>درگاه پرداخت</button>
      </>}
    </section>
  </div>;
}
