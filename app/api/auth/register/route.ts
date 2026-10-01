import { NextResponse } from "next/server";
import { authError, readAuthBody } from "@/lib/auth-request";
import { hashPassword, registerSchema } from "@/lib/auth";
import { issueOtp } from "@/lib/otp";
import { fileUserRepository } from "@/lib/user-repository";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const parsed = registerSchema.safeParse(await readAuthBody(request));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    const { firstName, lastName, email, phone, password } = parsed.data;
    if (await fileUserRepository.findByEmail(email)) throw new Error("EMAIL_EXISTS");
    if (await fileUserRepository.findByPhone(phone)) throw new Error("PHONE_EXISTS");
    const passwordHash = await hashPassword(password);
    const challenge = await issueOtp("register", phone, {
      registration: { name: `${firstName} ${lastName}`, email, phone, passwordHash }
    });
    return NextResponse.json({ challengeId: challenge.id, expiresIn: challenge.expiresIn }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const { message, status } = authError(error);
    return NextResponse.json({ error: message }, { status });
  }
}
