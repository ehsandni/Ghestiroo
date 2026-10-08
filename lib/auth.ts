import "server-only";
import argon2 from "argon2";
import { cookies } from "next/headers";
import { cache } from "react";
import { z } from "zod";
import { appConfig } from "@/lib/config";
import { decryptMfaSecret } from "@/lib/mfa-crypto";
import { createSession, readSession, sessionCookie, type SessionPayload } from "@/lib/session";
import { verifyTotp } from "@/lib/totp";
import { fileUserRepository, type User } from "@/lib/user-repository";
import { firstNameSchema, lastNameSchema } from "@/lib/person-name";

export function normalizePhone(value: string): string {
  return value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[\s-]/g, "");
}

export const phoneSchema = z.string().trim().transform(normalizePhone)
  .pipe(z.string().regex(/^09\d{9}$/, "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم داشته باشد."));

export const passwordSchema = z.string().min(8, "رمز عبور باید حداقل ۸ کاراکتر باشد.").max(128)
  .regex(/(?=.*\p{L})(?=.*\d)/u, "رمز عبور باید دست‌کم یک حرف و یک عدد داشته باشد.");

export const registerSchema = z.object({
  firstName: firstNameSchema,
  lastName: lastNameSchema,
  phone: phoneSchema,
  email: z.string().trim().email("ایمیل معتبر نیست.").transform((value) => value.toLowerCase()),
  password: passwordSchema,
  confirmPassword: z.string(),
  terms: z.literal("yes", { errorMap: () => ({ message: "پذیرش قوانین لازم است." }) })
}).refine((input) => input.password === input.confirmPassword, { path: ["confirmPassword"], message: "تکرار رمز عبور یکسان نیست." });

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "ایمیل یا شماره موبایل را وارد کنید.")
    .refine((value) => value.includes("@") ? z.string().email().safeParse(value).success : /^09\d{9}$/.test(normalizePhone(value)), "ایمیل یا شماره موبایل معتبر نیست."),
  password: z.string().min(1, "رمز عبور را وارد کنید."),
  code: z.string().trim().regex(/^\d{6}$/, "کد شش‌رقمی را وارد کنید.").optional()
});

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19 * 1024,
    timeCost: 2,
    parallelism: 1
  });
}

export type LoginResult =
  | { status: "ok"; user: User }
  | { status: "mfa_required" }
  | { status: "invalid" };

export async function authenticateUser(input: z.infer<typeof loginSchema>): Promise<LoginResult> {
  const identifier = input.identifier.trim();
  const user = identifier.includes("@")
    ? await fileUserRepository.findByEmail(identifier.toLowerCase())
    : await fileUserRepository.findByPhone(normalizePhone(identifier));
  if (!user || !(await argon2.verify(user.passwordHash, input.password))) return { status: "invalid" };

  if (appConfig.mfaEnabled && user.mfaEnabled) {
    if (!input.code || !user.mfaSecret) return { status: "mfa_required" };
    if (!verifyTotp(decryptMfaSecret(user.mfaSecret), user.email, input.code)) return { status: "invalid" };
  }
  return { status: "ok", user };
}

export function sessionForUser(user: Pick<User, "id" | "sessionVersion">): { value: string; payload: SessionPayload } {
  return createSession({ userId: user.id, version: user.sessionVersion ?? 0 });
}

/** Call only after all password/MFA or OTP checks succeed. */
export async function sessionAfterLogin(user: User): Promise<{ value: string; payload: SessionPayload }> {
  const current = await fileUserRepository.recordLogin(user.id, user.sessionVersion ?? 0);
  if (!current) throw new Error("USER_VERSION_CONFLICT");
  return sessionForUser(current);
}

export const getCurrentSession = cache(async (): Promise<SessionPayload | null> => {
  const cookieStore = await cookies();
  return readSession(cookieStore.get(sessionCookie.name)?.value);
});

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const session = await getCurrentSession();
  if (!session) return null;
  const user = await fileUserRepository.findById(session.userId);
  return user && (user.sessionVersion ?? 0) === (session.version ?? 0) ? user : null;
});

export { sessionCookie };
