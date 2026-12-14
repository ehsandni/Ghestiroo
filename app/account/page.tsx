import type { Metadata } from "next";
import { accountName } from "@/lib/account-name";
import { getCurrentUser } from "@/lib/auth";
import { AccountProfile } from "./account-profile";
import { EMPTY_PROFILE } from "./profile-model";
import { getProfile } from "./profile-repository";
import { todayInTehran } from "./birth-date-calendar";
import { safePurchaseReturn } from "@/lib/purchase-return";

export const metadata: Metadata = { title: "پروفایل کاربری", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  let profile = { ...EMPTY_PROFILE };
  let loadError = false;
  if (user) {
    try { profile = await getProfile(user.id); } catch { loadError = true; }
  }
  const returnTo = safePurchaseReturn(query.returnTo);
  const dashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL;
  const externalDashboard = dashboardUrl && /^https?:\/\//.test(dashboardUrl) ? dashboardUrl : null;
  return <AccountProfile key={user?.id ?? "guest"} user={user ? { id: user.id, name: accountName(user.name), firstName: user.firstName, lastName: user.lastName, phone: user.phone, email: user.email } : null} services={{
    connected: Boolean(process.env.ADMIN_API_ORIGIN && process.env.ADMIN_BRIDGE_SECRET),
    support: process.env.AVINA_SUPPORT_SYNC_ENABLED === "true",
    flights: process.env.AVINA_FLIGHT_ORDERS_ENABLED === "true",
    tours: process.env.AVINA_TOUR_APPLICATIONS_ENABLED === "true"
  }} initialProfile={profile} loadError={loadError} returnTo={returnTo} externalDashboard={externalDashboard} today={todayInTehran()} />;
}
