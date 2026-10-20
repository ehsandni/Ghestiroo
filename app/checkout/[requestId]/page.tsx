import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Checkout } from "./checkout";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تأیید خرید و روش پرداخت", robots: { index: false, follow: false } };

export default async function CheckoutPage({ params, searchParams }: { params: Promise<{ requestId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { requestId } = await params;
  if (!/^[a-f0-9]{32}$/.test(requestId)) notFound();
  const query = await searchParams;
  if (!await getCurrentUser()) redirect(`/login?next=${encodeURIComponent(`/checkout/${requestId}${query.payment_mode === "cash" ? "?payment_mode=cash" : ""}`)}`);
  return <Checkout requestId={requestId} initialMode={query.payment_mode === "cash" ? "cash" : "installments"} />;
}
