import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { TravelersCheckout } from "./travelers";
export const dynamic = "force-dynamic";
export const metadata = { title: "مسافران و پیش‌پرداخت سفر", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  if (!/^[a-f0-9]{32}$/.test(requestId)) notFound();
  if (!await getCurrentUser()) redirect(`/login?next=${encodeURIComponent(`/checkout/${requestId}/travelers`)}`);
  return <TravelersCheckout requestId={requestId} />;
}
