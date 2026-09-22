import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <section className="page-section"><div className="container dashboard-heading"><span className="eyebrow">حساب و سبد خرید</span><h1>سلام {user.name}</h1><p>در اینجا درخواست‌های سفر، وضعیت مدارک و برنامه پرداخت خود را می‌بینی.</p></div><div className="container dashboard-grid"><article><span>درخواست‌های فعال</span><strong>۰</strong><small>هنوز توری انتخاب نکرده‌ای.</small><Link href="/tours">دیدن تور ها ←</Link></article><article><span>وضعیت حساب</span><strong>{user.mfaEnabled ? "MFA فعال" : "MFA اختیاری"}</strong><small>لایه دوم ورود را از تنظیمات امنیتی مدیریت کن.</small><Link href="/dashboard/security">امنیت حساب ←</Link></article><article><span>سبد خرید</span><strong>خالی</strong><small>با انتخاب تور، خلاصه سفارش اینجا نمایش داده می‌شود.</small><Link href="/tours">انتخاب تور ←</Link></article></div></section>;
}
