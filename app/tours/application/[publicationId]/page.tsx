import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { checkPurchaseEligibility } from "@/app/account/actions";
import { PurchaseAccess } from "@/components/purchase-guard";
import { getCurrentUser } from "@/lib/auth";
import { tourPublicationPattern, type TourOffer } from "@/lib/avina-tour-application";
import { tourApplicationBuyer, tourApplicationRequest, tourApplicationsEnabled } from "@/lib/avina-tour-application-server";
import { TourApplicationForm } from "./tour-application-form";
import styles from "@/app/flights/[id]/passengers/passengers.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "درخواست خرید تور", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ publicationId: string }> }) {
  const { publicationId } = await params;
  if (!tourApplicationsEnabled() || !tourPublicationPattern.test(publicationId)) notFound();
  const eligibility = await checkPurchaseEligibility();
  const user = await getCurrentUser();
  if (eligibility.status !== "ready" || !user) {
    return <PurchaseAccess eligibility={user ? eligibility : { status: "unauthenticated" }} returnTo={`/tours/application/${publicationId}`} />;
  }
  const buyer = await tourApplicationBuyer(user);
  if (!buyer) return <section className={styles.page}><h1>اطلاعات خریدار</h1><Link href="/account">تکمیل اطلاعات حساب</Link></section>;
  const response = await tourApplicationRequest(user.id, `/catalog/${publicationId}`).catch(() => null);
  if (!response?.ok) {
    return <section className={styles.page}><h1>{response?.status === 409 ? "درخواست آنلاین این نوبت در دسترس نیست" : "ارتباط با کاتالوگ تور برقرار نشد"}</h1>
      <Link href="/tours">بازگشت به تورها</Link></section>;
  }
  const offer = await response.json() as TourOffer;
  return <TourApplicationForm offer={offer} buyer={{ name: `${buyer.firstName} ${buyer.lastName}`, phone: buyer.phone,
    address: buyer.address, postalCode: buyer.postalCode }} />;
}
