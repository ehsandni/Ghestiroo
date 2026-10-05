import { z } from "zod";

export const emailChangeSchema = z.object({
  email: z.string().max(274).trim().email("یک آدرس ایمیل معتبر وارد کنید.").max(254).transform((value) => value.toLowerCase()),
  currentPassword: z.string().min(1, "رمز عبور فعلی را وارد کنید.").max(128, "رمز عبور بیش از اندازه طولانی است.")
}).strict();
export type EmailChangeResult =
  | { status: "signed_out" | "unchanged" }
  | { status: "invalid"; errors: Partial<Record<"email" | "currentPassword", string>> }
  | { status: "error" | "unauthenticated"; message: string };
