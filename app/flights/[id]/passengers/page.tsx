import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readPublicCatalog } from "@/lib/public-catalog";
import { flightToday, mapFlightOffers, flightWithPlan, parseFlightMonths } from "@/lib/flights";
import { parsePassengers, passengerQuery, passengerSeats } from "@/lib/flight-passengers";
import { PassengerForm } from "./passenger-form";
import { readAvinaFlights } from "@/lib/avina-flights";
import { checkPurchaseEligibility } from "@/app/account/actions";
import { accountName } from "@/lib/account-name";
import { getCurrentUser, normalizePhone } from "@/lib/auth";
import { getProfile } from "@/app/account/profile-repository";
import { AvinaPassengerForm } from "./avina-passenger-form";
import { PurchaseAccess } from "@/components/purchase-guard";
import { nationalityOptions } from "@/lib/nationalities";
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
  const back = typeof query.back === "string" && /^\/flights(?:[?#].*)?$/.test(query.back) ? query.back : "/flights";
  const backQuery = back !== "/flights" ? `&back=${encodeURIComponent(back)}` : "";
  const eligibility = await checkPurchaseEligibility();
  const user = await getCurrentUser();
  if (eligibility.status !== "ready" || !user) return <PurchaseAccess eligibility={eligibility} returnTo={`/flights/${id}/passengers?${passengerQuery(group)}${periodQuery}${backQuery}`} />;
  if (/^avina-[a-f0-9]{32}$/.test(id)) {
    if (process.env.AVINA_FLIGHT_ORDERS_ENABLED !== "true") notFound();
    const current = await readAvinaFlights().catch(() => null);
    const offer = current?.find(item => item.id === id);
    if (!offer || offer.capacity < passengerSeats(group)) return <div className={styles.page}>
      <h1>{current ? "این پرواز یا ظرفیت انتخابی در دسترس نیست" : "ارتباط با کاتالوگ پرواز برقرار نشد"}</h1>
      <Link href={back}>بازگشت به جست‌وجو</Link><Link href="/dashboard?section=orders">پیگیری سفارش قبلی</Link>
    </div>;
    const profile = await getProfile(user.id).catch(() => null);
    return <AvinaPassengerForm buyer={{ name: accountName([user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.name.trim()), phone: normalizePhone(user.phone ?? ""), address: profile?.address || "" }} nationalities={nationalityOptions} key={id + passengerQuery(group)} offer={offer} group={group} back={back} />;
  }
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
