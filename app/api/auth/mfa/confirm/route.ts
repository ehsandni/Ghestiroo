import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, saveMfaEnrollment } from "@/lib/auth";
import { appConfig } from "@/lib/config";
import { verifyTotp } from "@/lib/totp";

const schema = z.object({ secret: z.string().min(16).max(128), code: z.string().regex(/^\d{6}$/) });

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!appConfig.mfaEnabled) return NextResponse.json({ error: "MFA در تنظیمات این محیط فعال نیست." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "ابتدا وارد حساب شوید." }, { status: 401 });
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success || !verifyTotp(parsed.data.secret, user.email, parsed.data.code)) return NextResponse.json({ error: "کد شش‌رقمی معتبر نیست." }, { status: 400 });
  await saveMfaEnrollment(user, parsed.data.secret);
  return NextResponse.json({ ok: true });
}
