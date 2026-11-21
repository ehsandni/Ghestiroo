import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AvinaOrders } from "./orders";
import styles from "../dashboard.module.css";

export const metadata: Metadata = { title: "سفارش‌های پرواز آوینا", robots: { index: false, follow: false } };

export default async function Page() {
  if (!await getCurrentUser()) redirect("/login?next=%2Fdashboard%2Favina-flights");
  return <div className={styles.page}>
    <Link href="/dashboard">بازگشت به حساب من</Link>
    <h1>سفارش‌های پرواز آوینا</h1>
    <AvinaOrders />
  </div>;
}
