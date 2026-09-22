import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { appConfig } from "@/lib/config";
import { createTotpEnrollment } from "@/lib/totp";

export const runtime = "nodejs";

export async function POST() {
  if (!appConfig.mfaEnabled) return NextResponse.json({ error: "MFA در تنظیمات این محیط فعال نیست." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "ابتدا وارد حساب شوید." }, { status: 401 });
  const enrollment = createTotpEnrollment(user.email);
  return NextResponse.json(enrollment, { headers: { "Cache-Control": "no-store" } });
}
