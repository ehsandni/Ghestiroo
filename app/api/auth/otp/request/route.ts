import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authError, readAuthBody } from "@/lib/auth-request";
import { phoneSchema } from "@/lib/auth";
import { appConfig } from "@/lib/config";
import { issueOtp } from "@/lib/otp";
import { fileUserRepository } from "@/lib/user-repository";

export const runtime = "nodejs";
const schema = z.object({ phone: phoneSchema, purpose: z.enum(["login", "reset"]) });

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await readAuthBody(request));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    const { phone, purpose } = parsed.data;
    const user = await fileUserRepository.findByPhone(phone);
    if (!user || (purpose === "login" && appConfig.mfaEnabled && user.mfaEnabled)) {
      return NextResponse.json({ challengeId: randomUUID(), expiresIn: 120 }, { headers: { "Cache-Control": "no-store" } });
    }
    const challenge = await issueOtp(purpose, phone, { userId: user.id });
    return NextResponse.json({ challengeId: challenge.id, expiresIn: challenge.expiresIn }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const { message, status } = authError(error);
    return NextResponse.json({ error: message }, { status });
  }
}
