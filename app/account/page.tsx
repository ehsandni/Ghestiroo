import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { AccountProfile } from "./account-profile";
import { EMPTY_PROFILE } from "./profile-model";
import { getProfile } from "./profile-repository";
import { todayInTehran } from "./birth-date-calendar";
import { safeTrainReturn } from "@/app/trains/train-return";

export const metadata: Metadata = { title: "پروفایل کاربری", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function safeReturnPath(value: string | string[] | undefined) {
  if (typeof value !== "string") return null;
  if (value.startsWith("/trains")) return safeTrainReturn(value);
  if (/^\/flights\/[a-zA-Z0-9-]{1,80}\/passengers\?travelers=(?:[1-9]|1[0-8])(?:&adults=[1-9]&children=[0-8]&infants=[0-9])?$/.test(value)) return value;
  return /^\/(hotels|flights|tours)(\/[a-z0-9-]+)?$/.test(value) ? value : null;
}

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  let profile = { ...EMPTY_PROFILE };
  let loadError = false;
  if (user) {
    try { profile = await getProfile(user.id); } catch { loadError = true; }
  }
  const dashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL;
  const externalDashboard = dashboardUrl && /^https?:\/\//.test(dashboardUrl) ? dashboardUrl : null;
  return <AccountProfile key={user?.id ?? "guest"} user={user ? { id: user.id, name: user.name, email: user.email } : null} initialProfile={profile} loadError={loadError} returnTo={safeReturnPath(query.returnTo)} externalDashboard={externalDashboard} today={todayInTehran()} />;
}
