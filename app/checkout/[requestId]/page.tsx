import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getProfile } from "@/app/account/profile-repository";
import { accountName } from "@/lib/account-name";
import { getCurrentUser, normalizePhone } from "@/lib/auth";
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
  const hasPaymentSelection = query.payment_mode === "cash" ||
    (query.payment_mode === "installments" && typeof query.months === "string" && [3, 4, 6, 9, 12].includes(Number(query.months)));
  const mode = query.payment_mode === "cash" ? "cash" : "installments";
  const choices = new URLSearchParams({payment_mode:mode,months:String(months),...(initialAmount && initialCash ? {deposit_amount:String(initialAmount),deposit_cash:String(initialCash)} : {})});
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/checkout/${requestId}?${choices}`)}`);
  const profile = await getProfile(user.id).catch(() => null);
  const buyer = {
    name: accountName([user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.name.trim()),
    phone: normalizePhone(user.phone ?? ""),
    address: profile?.address || "",
  };
  return <Checkout requestId={requestId} buyer={buyer} hasPaymentSelection={hasPaymentSelection} initialMode={mode} initialPercent={percent} initialMonths={months} initialAmount={initialAmount} initialCash={initialCash} />;
}
