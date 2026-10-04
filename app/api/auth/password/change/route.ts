import argon2 from "argon2";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, hashPassword, passwordSchema, sessionCookie } from "@/lib/auth";
import { authError, readAuthBody } from "@/lib/auth-request";
import { clearLoginFailures, isLoginBlocked, noteLoginFailure } from "@/lib/auth-throttle";
import { resetCookie } from "@/lib/reset-grant";
import { fileUserRepository } from "@/lib/user-repository";

export const runtime = "nodejs";

const schema = z.object({
  expectedUserId: z.string().uuid(),
  currentPassword: z.string().min(1, "رمز عبور فعلی را وارد کنید.").max(128),
  password: passwordSchema,
  confirmPassword: z.string().max(128)
}).refine((value) => value.password === value.confirmPassword, {
  path: ["confirmPassword"], message: "تکرار رمز عبور یکسان نیست."
}).refine((value) => value.password !== value.currentPassword, {
  path: ["password"], message: "رمز عبور جدید باید با رمز فعلی متفاوت باشد."
});

function failure(error: string, status: number, field?: string) {
  return NextResponse.json({ error, ...(field ? { field } : {}) }, {
    status, headers: { "Cache-Control": "no-store" }
  });
}

export async function POST(request: Request) {
  try {
    const body = await readAuthBody(request);
    const user = await getCurrentUser();
    if (!user) return failure("برای تغییر رمز، دوباره وارد حساب شوید.", 401);

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return failure(issue?.message || "اطلاعات ارسالی معتبر نیست.", 400, String(issue?.path[0] ?? ""));
    }
    // A form left open in another tab must never change a different account.
    if (parsed.data.expectedUserId !== user.id) return failure("حساب فعال تغییر کرده است. دوباره وارد حساب شوید.", 401);

    const throttleKey = `password-change:${user.id}`;
    if (await isLoginBlocked(throttleKey)) return failure("تعداد تلاش‌ها زیاد است. ۱۵ دقیقه بعد دوباره امتحان کنید.", 429);
    if (!(await argon2.verify(user.passwordHash, parsed.data.currentPassword))) {
      await noteLoginFailure(throttleKey);
      return failure("رمز عبور فعلی درست نیست.", 400, "currentPassword");
    }

    // Complete fallible bookkeeping before changing the password.
    await clearLoginFailures(throttleKey);
    const passwordHash = await hashPassword(parsed.data.password);
    const updated = await fileUserRepository.updatePasswordIfVersion(user.id, user.sessionVersion ?? 0, passwordHash);
    if (!updated) return failure("اطلاعات حساب تغییر کرده است. دوباره وارد حساب شوید.", 401);

    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(sessionCookie.name, "", { ...sessionCookie, maxAge: 0, expires: new Date(0) });
    response.cookies.set(resetCookie.name, "", { ...resetCookie, maxAge: 0, expires: new Date(0) });
    return response;
  } catch (error) {
    const { message, status } = authError(error);
    return failure(message, status);
  }
}
