import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { checkPurchaseEligibility } from "@/app/account/actions";
import { PurchaseAccess } from "@/components/purchase-guard";
import { getCurrentUser } from "@/lib/auth";
import { nationalityOptions } from "@/lib/nationalities";
import { tourPublicationPattern, type TourOffer } from "@/lib/avina-tour-application";
import { tourApplicationBuyer, tourApplicationRequest, tourApplicationsEnabled } from "@/lib/avina-tour-application-server";
import { TourApplicationForm } from "./tour-application-form";
import styles from "@/app/flights/[id]/passengers/passengers.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "درخواست خرید تور", robots: { index: false, follow: false } };

export default async function Page({ params, searchParams }: { params: Promise<{ publicationId: string }>; searchParams: Promise<Record<string,string|string[]|undefined>> }) {
  const { publicationId } = await params;
  if (!tourApplicationsEnabled() || !tourPublicationPattern.test(publicationId)) notFound();
  const query = await searchParams;
  const selection = new URLSearchParams();
  for (const name of ["hotel","room","travelers","tour_rooms"]) if (typeof query[name] === "string") selection.set(name,query[name].slice(0,200));
  const eligibility = await checkPurchaseEligibility();
  const user = await getCurrentUser();
  if (eligibility.status !== "ready" || !user) {
    return <PurchaseAccess eligibility={user ? eligibility : { status: "unauthenticated" }} returnTo={`/tours/application/${publicationId}?${selection}`} />;
  }
  const buyer = await tourApplicationBuyer(user);
  if (!buyer) return <section className={styles.page}><h1>اطلاعات خریدار</h1><Link href="/account">تکمیل اطلاعات حساب</Link></section>;
  const response = await tourApplicationRequest(user.id, `/catalog/${publicationId}`).catch(() => null);
  if (!response?.ok) {
    return <section className={styles.page}><h1>{response?.status === 409 ? "درخواست آنلاین این نوبت در دسترس نیست" : "ارتباط با کاتالوگ تور برقرار نشد"}</h1>
      <Link href="/tours">بازگشت به تورها</Link></section>;
  }
  const offer = await response.json() as TourOffer;
  return <TourApplicationForm offer={offer} nationalities={nationalityOptions} initialRoom={offer.rooms.find(r=>r.hotel===selection.get("hotel") && r.room===selection.get("room"))?.id}
    roomRequest={selection.get("tour_rooms")} initialTravelers={Number(selection.get("travelers"))} buyer={{ name: `${buyer.firstName} ${buyer.lastName}`, phone: buyer.phone,
    address: buyer.address, postalCode: buyer.postalCode }} />;
}
