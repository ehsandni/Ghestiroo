import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readPublicCatalog } from "@/lib/public-catalog";
import { flightToday, mapFlightOffers } from "@/lib/flights";
import { PassengerForm } from "./passenger-form";
import styles from "./passengers.module.css";

export const metadata: Metadata = { title: "تکمیل اطلاعات مسافران پرواز", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PassengerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ travelers?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(id)) notFound();
  let offers;
  try {
    const [tickets, carriers] = await Promise.all([readPublicCatalog("tickets", "", "flight"), readPublicCatalog("airlines")]);
    offers = mapFlightOffers(tickets, carriers.items, flightToday());
  } catch {
    return <div className={styles.page}><h1>دریافت اطلاعات پرواز انجام نشد</h1><p>لطفاً دوباره تلاش کن.</p><Link href={`/flights/${id}/passengers?travelers=${encodeURIComponent(query.travelers || "1")}`}>تلاش دوباره</Link></div>;
  }
  const offer = offers.find(item => item.id === id);
  if (!offer) return <div className={styles.page}><h1>این پرواز اکنون قابل انتخاب نیست</h1><p>مهلت یا وضعیت عرضهٔ پرواز تغییر کرده است. پرواز دیگری را انتخاب کن.</p><Link href="/flights">مشاهدهٔ پروازها ←</Link></div>;
  const count = typeof query.travelers === "string" && /^[1-9]$/.test(query.travelers) ? Number(query.travelers) : 1;
  if (offer.availability === "available" && offer.capacity && count > offer.capacity) return <div className={styles.page}><h1>تعداد مسافران بیشتر از ظرفیت اعلام‌شده است</h1><Link href={`/flights?scope=${offer.scope}`}>بازگشت و انتخاب تعداد مسافران ←</Link></div>;
  return <PassengerForm key={`${offer.id}-${count}`} offer={offer} count={count} today={flightToday()} />;
}
