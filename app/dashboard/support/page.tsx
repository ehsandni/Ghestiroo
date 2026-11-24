import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import styles from "../dashboard.module.css";
import { SupportConversation } from "./support-conversation";

export const metadata: Metadata = { title: "پشتیبانی", robots: { index: false, follow: false } };

export default async function Page() {
  if (process.env.AVINA_SUPPORT_SYNC_ENABLED !== "true") notFound();
  if (!await getCurrentUser()) redirect("/login?next=%2Fdashboard%2Fsupport");
  return <main className={styles.page}>
    <div className={styles.container}>
      <Link href="/dashboard">بازگشت به حساب من</Link>
      <h1>پشتیبانی</h1>
      <SupportConversation />
    </div>
  </main>;
}
