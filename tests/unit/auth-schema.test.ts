import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "@/lib/auth";

describe("authentication input", () => {
  const registration = (password = "securePassword123") => ({
    firstName: "  Test  ",
    lastName: "  User  ",
    phone: "۰۹۱۲ ۳۴۵ ۶۷۸۹",
    email: "  USER@Example.COM  ",
    password,
    confirmPassword: password,
    terms: "yes"
  });

  it("normalizes email, phone, and names during registration", () => {
    const result = registerSchema.parse(registration());

    expect(result).toMatchObject({ firstName: "Test", lastName: "User", phone: "09123456789", email: "user@example.com" });
  });

  it.each(["short1", "onlyletterslong", "1234567890"])("rejects weak registration password %s", (password) => {
    expect(registerSchema.safeParse(registration(password)).success).toBe(false);
  });

  it("accepts an eight-character password with letters and digits but rejects seven", () => {
    expect(registerSchema.safeParse(registration("Abcdefg1")).success).toBe(true);
    expect(registerSchema.safeParse(registration("Abcdef1")).success).toBe(false);
  });

  it("requires matching passwords and accepted terms", () => {
    expect(registerSchema.safeParse({ ...registration(), confirmPassword: "different" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...registration(), terms: "no" }).success).toBe(false);
  });

  it("requires a six-digit MFA code when one is supplied", () => {
    expect(loginSchema.safeParse({ identifier: "test@example.com", password: "password", code: "12345" }).success).toBe(false);
    expect(loginSchema.safeParse({ identifier: "test@example.com", password: "password", code: "123456" }).success).toBe(true);
  });
});
