import "server-only";
import { randomUUID } from "node:crypto";
import argon2 from "argon2";
import { cookies } from "next/headers";
import { cache } from "react";
import { z } from "zod";
import { appConfig } from "@/lib/config";
import { decryptMfaSecret, encryptMfaSecret } from "@/lib/mfa-crypto";
import { createSession, readSession, sessionCookie, type SessionPayload } from "@/lib/session";
import { verifyTotp } from "@/lib/totp";
import { fileUserRepository, type User } from "@/lib/user-repository";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "نام باید حداقل دو حرف باشد.").max(80),
  email: z.string().trim().email("ایمیل معتبر نیست.").transform((value) => value.toLowerCase()),
  password: z.string().min(10, "رمز عبور باید حداقل ۱۰ کاراکتر باشد.").max(128).regex(/(?=.*\p{L})(?=.*\d)/u, "رمز عبور باید دست‌کم یک حرف و یک عدد داشته باشد.")
});

export const loginSchema = z.object({
  email: z.string().trim().email("ایمیل معتبر نیست.").transform((value) => value.toLowerCase()),
  password: z.string().min(1, "رمز عبور را وارد کنید."),
  code: z.string().trim().regex(/^\d{6}$/, "کد شش‌رقمی را وارد کنید.").optional()
});

export async function registerUser(input: z.infer<typeof registerSchema>): Promise<User> {
  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
    memoryCost: 19 * 1024,
    timeCost: 2,
    parallelism: 1
  });
  return fileUserRepository.create({
    id: randomUUID(),
    name: input.name,
    email: input.email,
    passwordHash,
    mfaEnabled: false,
    createdAt: new Date().toISOString()
  });
}

export type LoginResult =
  | { status: "ok"; user: User }
  | { status: "mfa_required" }
  | { status: "invalid" };

export async function authenticateUser(input: z.infer<typeof loginSchema>): Promise<LoginResult> {
  const user = await fileUserRepository.findByEmail(input.email);
  if (!user || !(await argon2.verify(user.passwordHash, input.password))) return { status: "invalid" };

  if (appConfig.mfaEnabled && user.mfaEnabled) {
    if (!input.code || !user.mfaSecret) return { status: "mfa_required" };
    if (!verifyTotp(decryptMfaSecret(user.mfaSecret), user.email, input.code)) return { status: "invalid" };
  }
  return { status: "ok", user };
}

export function sessionForUser(user: Pick<User, "id">): { value: string; payload: SessionPayload } {
  return createSession({ userId: user.id });
}

export const getCurrentSession = cache(async (): Promise<SessionPayload | null> => {
  const cookieStore = await cookies();
  return readSession(cookieStore.get(sessionCookie.name)?.value);
});

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const session = await getCurrentSession();
  return session ? fileUserRepository.findById(session.userId) : null;
});

export async function saveMfaEnrollment(user: User, secret: string): Promise<void> {
  await fileUserRepository.update({ ...user, mfaEnabled: true, mfaSecret: encryptMfaSecret(secret) });
}

export { sessionCookie };
