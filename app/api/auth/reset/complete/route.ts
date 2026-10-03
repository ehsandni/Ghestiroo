import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authError, readAuthBody } from "@/lib/auth-request";
import { hashPassword, passwordSchema, sessionCookie } from "@/lib/auth";
import { readResetGrant, resetCookie } from "@/lib/reset-grant";
import { fileUserRepository } from "@/lib/user-repository";

export const runtime = "nodejs";
const schema = z.object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "تکرار رمز عبور یکسان نیست." });

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await readAuthBody(request));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    const cookieStore = await cookies();
    const grant = readResetGrant(cookieStore.get(resetCookie.name)?.value);
    if (!grant) return NextResponse.json({ error: "مهلت تغییر رمز تمام شده است. دوباره کد بگیرید." }, { status: 401 });
    const passwordHash = await hashPassword(parsed.data.password);
    const updated = await fileUserRepository.updatePasswordIfVersion(grant.userId, grant.version, passwordHash);
    if (!updated) return NextResponse.json({ error: "این درخواست دیگر معتبر نیست." }, { status: 401 });
    cookieStore.set(resetCookie.name, "", { ...resetCookie, maxAge: 0 });
    cookieStore.delete(sessionCookie.name);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const { message, status } = authError(error);
    return NextResponse.json({ error: message }, { status });
  }
}
