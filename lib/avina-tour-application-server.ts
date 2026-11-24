import "server-only";
import { getProfile } from "@/app/account/profile-repository";
import { getProfileCompletion } from "@/app/account/profile-model";
import { storedBirthDate } from "@/app/account/birth-date-calendar";
import type { User } from "@/lib/user-repository";

export function tourApplicationsEnabled() {
  return process.env.AVINA_TOUR_APPLICATIONS_ENABLED === "true";
}

export async function tourApplicationBuyer(user: User) {
  const profile = await getProfile(user.id);
  const birth = storedBirthDate(profile.birthDate);
  if (!getProfileCompletion(profile).isComplete || !birth || !user.firstName || !user.lastName || !user.phone) return null;
  return { firstName: user.firstName, lastName: user.lastName, birthDate: birth.toISOString().slice(0, 10),
    nationalId: profile.nationalId, phone: user.phone, address: profile.address, postalCode: profile.postalCode };
}

export async function tourApplicationRequest(userId: string, path: string, payload?: unknown) {
  const origin = process.env.ADMIN_API_ORIGIN;
  const secret = process.env.ADMIN_BRIDGE_SECRET;
  if (!origin || !secret) throw new Error("اتصال درخواست تور تنظیم نشده است.");
  return fetch(new URL(`/internal/avina/tour-applications${path}`, origin), {
    method: payload === undefined ? "GET" : "POST",
    body: payload === undefined ? undefined : JSON.stringify(payload),
    headers: { Authorization: `Bearer ${secret}`, "X-Customer-Id": userId, "Content-Type": "application/json" },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(32_000),
  });
}
