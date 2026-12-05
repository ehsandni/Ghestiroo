"use server";

import { getCurrentUser } from "@/lib/auth";
import { getProfileCompletion, PROFILE_FIELDS, validateProfile, type PurchaseEligibilityResult, type SaveProfileResult } from "./profile-model";
import { getProfile, persistProfile } from "./profile-repository";

export async function saveProfile(input: FormData, expectedUserId: string): Promise<SaveProfileResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "unauthenticated", message: "برای ذخیرهٔ اطلاعات، وارد حساب خود شوید." };
    // The expected owner only detects a stale form; the session remains the
    // authority. A different account may have signed in from another tab.
    if (typeof expectedUserId !== "string" || user.id !== expectedUserId) {
      return { status: "unauthenticated", message: "حساب فعال تغییر کرده است. برای ادامه، صفحهٔ پروفایل را دوباره باز کنید." };
    }
    // Next's development action logger enumerates plain-object arguments.
    // FormData keeps the personal fields out of those argument log lines.
    if (!(input instanceof FormData)) {
      return { status: "invalid", errors: { address: "اطلاعات ارسالی معتبر نیست؛ دوباره تلاش کنید." } };
    }
    const values: Record<string, string> = {};
    for (const [key, value] of input.entries()) {
      if (!PROFILE_FIELDS.some((field) => field.key === key) || Object.hasOwn(values, key) || typeof value !== "string") {
        return { status: "invalid", errors: { address: "اطلاعات ارسالی معتبر نیست؛ دوباره تلاش کنید." } };
      }
      values[key] = value;
    }
    const result = validateProfile(values, { allowPartial: true });
    if (!result.success) return { status: "invalid", errors: result.errors };
    const profile = await persistProfile(user.id, result.profile);
    return { status: "saved", profile };
  } catch {
    return { status: "error", message: "ذخیرهٔ اطلاعات انجام نشد. لطفاً دوباره تلاش کنید." };
  }
}

export async function checkPurchaseEligibility(sessionOnly = false): Promise<PurchaseEligibilityResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { status: "unauthenticated" };
    if (sessionOnly) return { status: "ready" };
    // Re-read persisted fields on each attempt; browser state never grants access.
    const completion = getProfileCompletion(await getProfile(user.id));
    return completion.isComplete ? { status: "ready" } : { status: "incomplete", missing: completion.missing };
  } catch {
    return { status: "error", message: "بررسی اطلاعات حساب انجام نشد. لطفاً دوباره تلاش کنید." };
  }
}
