import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionCookie, sessionAfterLogin } from "@/lib/auth";
import { authError, readAuthBody } from "@/lib/auth-request";
import { verifyOtp } from "@/lib/otp";
import { createResetGrant, resetCookie } from "@/lib/reset-grant";
import { fileUserRepository } from "@/lib/user-repository";

export const runtime = "nodejs";
const schema = z.object({
  challengeId: z.string().uuid(),
  purpose: z.enum(["register", "login", "reset"]),
  code: z.string().regex(/^\d{6}$/, "کد شش‌رقمی را وارد کنید.")
});

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await readAuthBody(request));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    const { challengeId, purpose, code } = parsed.data;
    const challenge = await verifyOtp(challengeId, code, purpose);
    const cookieStore = await cookies();
    if (purpose === "register") {
      const registration = challenge.registration;
      if (!registration) throw new Error("BAD_BODY");
      const user = await fileUserRepository.create({
        id: randomUUID(), ...registration, mfaEnabled: false, sessionVersion: 0,
        createdAt: new Date().toISOString()
      });
      const session = await sessionAfterLogin(user);
      cookieStore.set(sessionCookie.name, session.value, sessionCookie);
      return NextResponse.json({ ok: true, next: "/dashboard" }, { headers: { "Cache-Control": "no-store" } });
    }
    if (!challenge.userId) throw new Error("BAD_BODY");
    const user = await fileUserRepository.findById(challenge.userId);
    if (!user) return NextResponse.json({ error: "حساب پیدا نشد." }, { status: 404 });
    if (purpose === "login") {
      const session = await sessionAfterLogin(user);
      cookieStore.set(sessionCookie.name, session.value, sessionCookie);
      return NextResponse.json({ ok: true, next: "/dashboard" }, { headers: { "Cache-Control": "no-store" } });
    }
    cookieStore.set(resetCookie.name, createResetGrant(user.id, user.sessionVersion ?? 0), resetCookie);
    return NextResponse.json({ ok: true, next: "/reset-password" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const { message, status } = authError(error);
    return NextResponse.json({ error: message }, { status });
  }
}
