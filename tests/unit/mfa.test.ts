import { randomBytes } from "node:crypto";
import * as OTPAuth from "otpauth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptMfaSecret, encryptMfaSecret } from "@/lib/mfa-crypto";
import { createTotpEnrollment, verifyTotp } from "@/lib/totp";

describe("MFA secrets and codes", () => {
  beforeEach(() => {
    vi.stubEnv("MFA_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
  });

  afterEach(() => vi.unstubAllEnvs());

  it("encrypts stored secrets and rejects modified ciphertext", () => {
    const original = "an-enrollment-secret";
    const encrypted = encryptMfaSecret(original);
    const [iv, tag, ciphertext] = encrypted.split(".");

    expect(encrypted).not.toContain(original);
    expect(decryptMfaSecret(encrypted)).toBe(original);
    const modifiedCiphertext = Buffer.from(ciphertext, "base64url");
    modifiedCiphertext[0] ^= 1;
    expect(() => decryptMfaSecret(`${iv}.${tag}.${modifiedCiphertext.toString("base64url")}`)).toThrow();
    expect(() => decryptMfaSecret("bad-value")).toThrow();
  });

  it("accepts an enrollment code and rejects a different code", () => {
    const email = "test@example.test";
    const enrollment = createTotpEnrollment(email);
    const code = new OTPAuth.TOTP({ issuer: "Ghestiroo", label: email, secret: enrollment.secret }).generate();
    const wrongCode = String((Number(code) + 1) % 1_000_000).padStart(6, "0");

    expect(enrollment.otpauthUrl).toContain("otpauth://totp/");
    expect(verifyTotp(enrollment.secret, email, code)).toBe(true);
    expect(verifyTotp(enrollment.secret, email, wrongCode)).toBe(false);
  });
});
