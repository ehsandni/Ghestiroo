import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { registerSchema, registerUser, sessionCookie, sessionForUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const parsed = registerSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  try {
    const user = await registerUser(parsed.data);
    const session = sessionForUser(user);
    const cookieStore = await cookies();
    cookieStore.set(sessionCookie.name, session.value, sessionCookie);
    return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email } }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "EMAIL_EXISTS") return NextResponse.json({ error: "برای این ایمیل حسابی وجود دارد." }, { status: 409 });
    return NextResponse.json({ error: "ساخت حساب ممکن نشد." }, { status: 500 });
  }
}
