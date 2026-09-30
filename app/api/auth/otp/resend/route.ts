import { NextResponse } from "next/server";
import { z } from "zod";
import { authError, readAuthBody } from "@/lib/auth-request";
import { resendRegistrationOtp } from "@/lib/otp";

export const runtime = "nodejs";
const schema = z.object({ challengeId: z.string().uuid() });

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await readAuthBody(request));
    if (!parsed.success) return NextResponse.json({ error: "درخواست معتبر نیست." }, { status: 400 });
    const challenge = await resendRegistrationOtp(parsed.data.challengeId);
    return NextResponse.json({ challengeId: challenge.id, expiresIn: challenge.expiresIn }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const { message, status } = authError(error);
    return NextResponse.json({ error: message }, { status });
  }
}
