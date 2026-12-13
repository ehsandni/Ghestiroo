import type { Metadata } from "next";
import { accountName } from "@/lib/account-name";
import { getCurrentUser } from "@/lib/auth";
import { AccountProfile } from "./account-profile";
import { redirect } from "next/navigation";
import { EMPTY_PROFILE, getProfileCompletion } from "./profile-model";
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
  if (user && !loadError && returnTo && getProfileCompletion(profile).isComplete) redirect(returnTo);
  const dashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL;
  const externalDashboard = dashboardUrl && /^https?:\/\//.test(dashboardUrl) ? dashboardUrl : null;
  return <AccountProfile key={user?.id ?? "guest"} user={user ? { id: user.id, name: accountName(user.name), firstName: user.firstName, lastName: user.lastName, email: user.email } : null} initialProfile={profile} loadError={loadError} returnTo={returnTo} externalDashboard={externalDashboard} today={todayInTehran()} />;
}
