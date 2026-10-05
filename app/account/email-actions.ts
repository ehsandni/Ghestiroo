"use server";

import argon2 from "argon2";
import { cookies } from "next/headers";
import { getCurrentUser, sessionCookie } from "@/lib/auth";
import { clearLoginFailures, isLoginBlocked, noteLoginFailure } from "@/lib/auth-throttle";
import { resetCookie } from "@/lib/reset-grant";
import { fileUserRepository } from "@/lib/user-repository";
import { emailChangeSchema, type EmailChangeResult } from "./email-model";

export async function changeAccountEmail(input: FormData, expectedUserId: string): Promise<EmailChangeResult> {
  try {
    const user = await getCurrentUser();
    if (!user || typeof expectedUserId !== "string" || user.id !== expectedUserId) {
      return { status: "unauthenticated", message: "حساب فعال تغییر کرده است. دوباره وارد حساب شوید." };
    }
    if (!(input instanceof FormData)) return { status: "invalid", errors: { email: "اطلاعات ارسالی معتبر نیست." } };
    const values: Record<string, string> = {};
    for (const [key, value] of input.entries()) {
      if (!["email", "currentPassword"].includes(key) || Object.hasOwn(values, key) || typeof value !== "string") return { status: "invalid", errors: { email: "اطلاعات ارسالی معتبر نیست." } };
      values[key] = value;
    }
    const parsed = emailChangeSchema.safeParse(values);
    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      return { status: "invalid", errors: { email: errors.email?.[0], currentPassword: errors.currentPassword?.[0] } };
    }
    if (parsed.data.email === user.email.toLowerCase()) return { status: "unchanged" };

    const throttleKey = `email-change:${user.id}`;
    if (await isLoginBlocked(throttleKey)) return { status: "error", message: "تعداد تلاش‌ها زیاد است. ۱۵ دقیقه بعد دوباره امتحان کنید." };
    if (!(await argon2.verify(user.passwordHash, parsed.data.currentPassword))) {
      await noteLoginFailure(throttleKey);
      return { status: "invalid", errors: { currentPassword: "رمز عبور فعلی درست نیست." } };
    }
    // Complete fallible setup before the atomic email/session-version change.
    const cookieStore = await cookies();
    await clearLoginFailures(throttleKey);
    const updated = await fileUserRepository.updateEmailIfVersion(user.id, user.sessionVersion ?? 0, parsed.data.email);
    if (!updated) return { status: "unauthenticated", message: "اطلاعات حساب تغییر کرده است. دوباره وارد حساب شوید." };
    cookieStore.delete(sessionCookie.name);
    cookieStore.delete(resetCookie.name);
    return { status: "signed_out" };
  } catch (error) {
    if (error instanceof Error && error.message === "EMAIL_EXISTS") return { status: "invalid", errors: { email: "این ایمیل قبلاً برای حساب دیگری ثبت شده است." } };
    return { status: "error", message: "تغییر ایمیل انجام نشد. لطفاً دوباره تلاش کنید." };
  }
}
