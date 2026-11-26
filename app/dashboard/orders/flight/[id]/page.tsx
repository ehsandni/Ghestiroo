import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { FlightPurchase } from "./purchase";
import styles from "../../../requests/requests.module.css";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!await getCurrentUser()) redirect("/login?next=" + encodeURIComponent("/dashboard/orders/flight/" + id));
  return <main className={styles.page}><Link href="/dashboard?section=orders">بازگشت به سفارش‌های من</Link>
    <h1>ادامهٔ خرید بلیط پرواز</h1><FlightPurchase id={id} /></main>;
}
