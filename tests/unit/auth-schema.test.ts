import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "@/lib/auth";

describe("authentication input", () => {
  it("normalizes email and trims names during registration", () => {
    const result = registerSchema.parse({
      name: "  Test User  ",
      email: "  USER@Example.COM  ",
      password: "securePassword123"
    });

    expect(result).toMatchObject({ name: "Test User", email: "user@example.com" });
  });

  it.each(["short1", "onlyletterslong", "1234567890"])("rejects weak registration password %s", (password) => {
    expect(registerSchema.safeParse({ name: "Test", email: "test@example.com", password }).success).toBe(false);
  });

  it("requires a six-digit MFA code when one is supplied", () => {
    expect(loginSchema.safeParse({ email: "test@example.com", password: "password", code: "12345" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "test@example.com", password: "password", code: "123456" }).success).toBe(true);
  });
});
