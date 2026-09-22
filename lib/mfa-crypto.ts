import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { appConfig } from "@/lib/config";

function key(): Buffer {
  const configuredKey = process.env.MFA_ENCRYPTION_KEY;
  if (configuredKey) {
    const decoded = Buffer.from(configuredKey, "base64");
    if (decoded.length === 32) return decoded;
  }
  if (!appConfig.isProduction) return createHash("sha256").update("development-only-mfa-encryption-key").digest();
  throw new Error("MFA_ENCRYPTION_KEY must be a base64-encoded 32-byte value in production.");
}

export function encryptMfaSecret(plainText: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  return `${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptMfaSecret(value: string): string {
  const [ivValue, tagValue, encryptedValue] = value.split(".");
  if (!ivValue || !tagValue || !encryptedValue) throw new Error("Stored MFA secret is malformed.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, "base64url")),
    decipher.final()
  ]).toString("utf8");
}
