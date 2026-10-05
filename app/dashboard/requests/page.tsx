import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { FinanceRequests } from "./requests";
import styles from "./requests.module.css";

export const metadata: Metadata = { title: "پرونده‌های خرید اقساطی من", robots: { index: false, follow: false } };
export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <div className={styles.page}><Link href="/dashboard">بازگشت به حساب من ←</Link><h1>پرونده‌های خرید اقساطی من</h1><p>پیش‌پرداخت، ضمانت، قرارداد و اقساط سفرهایت را اینجا پیگیری کن.</p><details className={styles.identity}><summary>شناسهٔ اتصال حساب من به پرونده</summary><p>این شناسه را برای اتصال پرونده به کارشناس فروش بده.</p><code>{user.id}</code></details><FinanceRequests /></div>;
}
