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
  const percent = /^(?:[3-8]\d|90)$/.test(String(query.deposit_percent || "")) ? Number(query.deposit_percent) : 30;
  const initialAmount = /^[1-9]\d{0,12}$/.test(String(query.deposit_amount || "")) && Number(query.deposit_amount)<=9_000_000_000_000 ? Number(query.deposit_amount) : undefined;
  const initialCash = /^[1-9]\d{0,12}$/.test(String(query.deposit_cash || "")) ? Number(query.deposit_cash) : undefined;
  const months = [3,4,6,9,12].includes(Number(query.months)) ? Number(query.months) : 6;
  const mode = query.payment_mode === "cash" ? "cash" : "installments";
  const choices = new URLSearchParams({payment_mode:mode,months:String(months),...(initialAmount && initialCash ? {deposit_amount:String(initialAmount),deposit_cash:String(initialCash)} : {})});
  if (!await getCurrentUser()) redirect(`/login?next=${encodeURIComponent(`/checkout/${requestId}?${choices}`)}`);
  return <Checkout requestId={requestId} initialMode={mode} initialPercent={percent} initialMonths={months} initialAmount={initialAmount} initialCash={initialCash} />;
}
