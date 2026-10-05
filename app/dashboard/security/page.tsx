import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PasswordChangeForm } from "./password-change-form";
import styles from "./security.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "امنیت حساب" };

export default async function SecurityPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <section className={styles.page}>
      <div className={styles.container}>
        <Link className={styles.back} href="/dashboard">بازگشت به حساب کاربری</Link>
        <header className={styles.heading}>
          <h1>امنیت حساب</h1>
          <p>رمز عبور حساب خود را مدیریت کنید.</p>
        </header>
        <PasswordChangeForm userId={user.id} />
      </div>
    </section>
  );
}
