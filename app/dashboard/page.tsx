import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { accountName } from "@/lib/account-name";
import { getCurrentUser } from "@/lib/auth";
import { AccountProfile } from "@/app/account/account-profile";
import { getProfile } from "@/app/account/profile-repository";
import { EMPTY_PROFILE } from "@/app/account/profile-model";
import { todayInTehran } from "@/app/account/birth-date-calendar";
import { tourApplicationsEnabled } from "@/lib/avina-tour-application-server";
import { FinanceRequests } from "./requests/requests";
import { SupportConversation } from "./support/support-conversation";
import { DashboardIcon } from "./dashboard-icon";
import { LogoutButton } from "./logout-button";
import styles from "./passenger-panel.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "پنل کاربری مسافر", robots: { index: false, follow: false } };

const tabs = [
  { id: "orders", label: "خریدها و فاکتورها", title: "سفارش‌ها و فاکتورها", icon: "ticket" },
  { id: "support", label: "تیکت پشتیبانی", title: "تیکت پشتیبانی", icon: "headphones" },
  { id: "profile", label: "اطلاعات حساب", title: "اطلاعات مسافر", icon: "user" },
  { id: "installments", label: "اقساط من", title: "اقساط و سررسیدها", icon: "calendar" },
] as const;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ section?: string | string[] }> }) {
  const query = await searchParams;
  const tab = tabs.find(item => item.id === query.section) ?? tabs[0];
  const href = "/dashboard?section=" + tab.id;
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=" + encodeURIComponent(href));
  const profile = tab.id === "profile" ? await getProfile(user.id).catch(() => null) : null;
  return <div className={styles.page}><div className={styles.layout}>
    <aside className={styles.sidebar}>
      <header className={styles.identity}>
        <span className={styles.avatar}><DashboardIcon name="user" /></span>
        <small>پنل کاربری مسافر</small>{accountName(user.name) && <strong><bdi>{user.name}</bdi></strong>}
        <bdi className={styles.contact}>{user.phone || user.email}</bdi>
      </header>
      <nav className={styles.nav} aria-label="بخش‌های حساب مسافر">
        {tabs.map(item => <Link key={item.id} href={"/dashboard?section=" + item.id} aria-current={item.id === tab.id ? "page" : undefined}><DashboardIcon name={item.icon} />{item.label}</Link>)}
      </nav>
      <div className={styles.logout}><LogoutButton /></div>
    </aside>
    <section className={styles.main} aria-labelledby="panel-heading">
      <header className={styles.heading}><div>{tab.id !== "support" && <small>{tab.id === "orders" ? "سوابق خرید" : tab.label}</small>}<h1 id="panel-heading">{tab.title}</h1></div>
        {tab.id === "profile" ? <Link href="/dashboard/security">امنیت حساب</Link> : tab.id === "orders" && tourApplicationsEnabled() ? <Link href="/dashboard/avina-tours">درخواست‌های تور</Link> : null}
      </header>
      {tab.id === "support" ? <section className={styles.records}>{process.env.AVINA_SUPPORT_SYNC_ENABLED === "true" ? <SupportConversation /> : <Link href="/contact">تماس با پشتیبانی</Link>}</section> : tab.id === "profile"
        ? <AccountProfile embedded user={{ id: user.id, name: accountName(user.name), firstName: user.firstName, lastName: user.lastName, email: user.email }} initialProfile={profile ?? EMPTY_PROFILE} loadError={!profile} today={todayInTehran()} externalDashboard={null} returnTo={null} />
        : <section id={tab.id === "installments" ? "installments-heading" : "purchases-heading"} className={styles.records}><FinanceRequests key={tab.id} view={tab.id} flights={tab.id === "orders" && process.env.AVINA_FLIGHT_ORDERS_ENABLED === "true"} /></section>}
    </section>
  </div></div>;
}
