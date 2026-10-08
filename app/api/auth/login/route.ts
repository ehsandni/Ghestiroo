import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authenticateUser, loginSchema, normalizePhone, sessionCookie, sessionAfterLogin } from "@/lib/auth";
import { authError, readAuthBody } from "@/lib/auth-request";
import { clearLoginFailures, isLoginBlocked, noteLoginFailure } from "@/lib/auth-throttle";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const parsed = loginSchema.safeParse(await readAuthBody(request));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    const { identifier } = parsed.data;
    const throttleKey = identifier.includes("@") ? identifier.toLowerCase() : normalizePhone(identifier);
    if (await isLoginBlocked(throttleKey)) return NextResponse.json({ error: "تعداد تلاش‌ها زیاد است. ۱۵ دقیقه بعد دوباره امتحان کنید." }, { status: 429 });
    const result = await authenticateUser(parsed.data);
    if (result.status === "mfa_required") return NextResponse.json({ error: "کد امنیتی حساب را وارد کنید.", mfaRequired: true }, { status: 401 });
    if (result.status === "invalid") {
      await noteLoginFailure(throttleKey);
      return NextResponse.json({ error: "اطلاعات ورود درست نیست." }, { status: 401 });
    }
    await clearLoginFailures(throttleKey);
    const session = await sessionAfterLogin(result.user);
    const cookieStore = await cookies();
    cookieStore.set(sessionCookie.name, session.value, sessionCookie);
    return NextResponse.json({ user: { id: result.user.id, name: result.user.name, email: result.user.email } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const { message, status } = authError(error);
    return NextResponse.json({ error: message }, { status });
  }
}
