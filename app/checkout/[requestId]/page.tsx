import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Checkout } from "./checkout";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تأیید خرید و انتخاب اقساط", robots: { index: false, follow: false } };

export default async function CheckoutPage({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  if (!/^[a-f0-9]{32}$/.test(requestId)) notFound();
  if (!await getCurrentUser()) redirect(`/login?next=${encodeURIComponent(`/checkout/${requestId}`)}`);
  return <Checkout requestId={requestId} />;
}
