import Link from "next/link";

const configuredDashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL;
const hasExternalDashboard = Boolean(configuredDashboardUrl && /^https?:\/\//.test(configuredDashboardUrl));

export default function AccountEntryPage() {
  const href = hasExternalDashboard ? configuredDashboardUrl! : "/login";
  return <section className="page-section"><div className="container account-entry"><div><span className="eyebrow">حساب و سبد خرید</span><h1>نقطهٔ ورود سایت به داشبورد شما</h1><p>فرانت سایت مستقل است و صفحه‌های عمومی را کامل نمایش می‌دهد. با قراردادن آدرس پنل آمادهٔ شما در <code>NEXT_PUBLIC_DASHBOARD_URL</code>، این دکمه کاربر را مستقیم به همان پنل می‌برد؛ تا آن زمان، مسیر ورود داخلی نمایش داده می‌شود.</p></div><div className="account-entry-card"><span>{hasExternalDashboard ? "اتصال داشبورد فعال است" : "آمادهٔ اتصال به داشبورد"}</span><strong>حساب، سفارش‌ها و سبد خرید</strong><p>{hasExternalDashboard ? "برای مدیریت درخواست‌ها وارد پنل شوید." : "این بخش در مرحلهٔ اتصال، با داشبورد موجود شما جایگزین می‌شود."}</p><Link className="primary-button" href={href} {...(hasExternalDashboard ? { target: "_blank", rel: "noreferrer" } : {})}>{hasExternalDashboard ? "ورود به داشبورد" : "ورود به حساب"}</Link></div></div></section>;
}
