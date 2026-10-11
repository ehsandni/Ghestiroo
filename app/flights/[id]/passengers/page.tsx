import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readPublicCatalog } from "@/lib/public-catalog";
import { flightToday, mapFlightOffers, flightWithPlan, parseFlightMonths } from "@/lib/flights";
import { parsePassengers, passengerQuery, passengerSeats } from "@/lib/flight-passengers";
import { PassengerForm } from "./passenger-form";
import { checkPurchaseEligibility } from "@/app/account/actions";
import { PurchaseAccess } from "@/components/purchase-guard";
import styles from "./passengers.module.css";

export const metadata: Metadata = { title: "تکمیل اطلاعات مسافران پرواز", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PassengerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(id)) notFound();
  const group = parsePassengers(query);
  if (!group) return <div className={styles.page}><h1>ترکیب مسافران معتبر نیست</h1><p>حداقل یک بزرگسال، حداکثر ۹ بزرگسال و کودک و یک نوزاد به‌ازای هر بزرگسال انتخاب کن.</p><Link href="/flights">بازگشت و اصلاح مسافران ←</Link></div>;
  let offers, defaultMonths = 6;
  const periodQuery = typeof query.months === "string" ? `&months=${encodeURIComponent(query.months)}` : "";
  const eligibility = await checkPurchaseEligibility();
  if (eligibility.status !== "ready") return <PurchaseAccess eligibility={eligibility} returnTo={`/flights/${id}/passengers?${passengerQuery(group)}${periodQuery}`} />;
  try {
    const [tickets, carriers] = await Promise.all([readPublicCatalog("tickets", "", "flight"), readPublicCatalog("airlines")]);
    offers = mapFlightOffers(tickets, carriers.items, flightToday());
    defaultMonths = parseFlightMonths(tickets.flight_default_months);
  } catch {
    return <div className={styles.page}><h1>دریافت اطلاعات پرواز انجام نشد</h1><p>لطفاً دوباره تلاش کن.</p><Link href={`/flights/${id}/passengers?${passengerQuery(group)}${periodQuery}`}>تلاش دوباره</Link></div>;
  }
  const baseOffer = offers.find(item => item.id === id);
  if (!baseOffer) return <div className={styles.page}><h1>این پرواز اکنون قابل انتخاب نیست</h1><p>مهلت یا وضعیت عرضهٔ پرواز تغییر کرده است. پرواز دیگری را انتخاب کن.</p><Link href="/flights">مشاهدهٔ پروازها ←</Link></div>;
  const months = query.months === undefined ? (baseOffer.months === 12 ? 12 : defaultMonths) : typeof query.months === "string" && /^(3|4|6|9|12)$/.test(query.months) ? Number(query.months) : 0;
  if (!baseOffer.plans.some(plan => plan.months === months)) return <div className={styles.page}><h1>دوره اقساط این پرواز معتبر نیست</h1><Link href="/flights">بازگشت و انتخاب دوره اقساط ←</Link></div>;
  const offer = flightWithPlan(baseOffer, months);
  if (offer.availability === "available" && offer.capacity && passengerSeats(group) > offer.capacity) return <div className={styles.page}><h1>تعداد مسافران بیشتر از ظرفیت اعلام‌شده است</h1><Link href={`/flights?scope=${offer.scope}`}>بازگشت و انتخاب تعداد مسافران ←</Link></div>;
  return <PassengerForm key={`${offer.id}-${passengerQuery(group)}`} offer={offer} group={group} today={flightToday()} />;
}
