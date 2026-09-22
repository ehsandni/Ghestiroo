import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authenticateUser, loginSchema, sessionCookie, sessionForUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const parsed = loginSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  const result = await authenticateUser(parsed.data);
  if (result.status === "mfa_required") return NextResponse.json({ error: "کد MFA را وارد کنید.", mfaRequired: true }, { status: 401 });
  if (result.status === "invalid") return NextResponse.json({ error: "ایمیل، رمز عبور یا کد MFA درست نیست." }, { status: 401 });
  const session = sessionForUser(result.user);
  const cookieStore = await cookies();
  cookieStore.set(sessionCookie.name, session.value, sessionCookie);
  return NextResponse.json({ user: { id: result.user.id, name: result.user.name, email: result.user.email } });
}
