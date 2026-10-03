import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { sessionSecret } from "@/lib/config";

type Grant = { userId: string; version: number; expiresAt: number };
function sign(encoded: string): string {
  return createHmac("sha256", sessionSecret()).update(`reset:${encoded}`).digest("base64url");
}
export function createResetGrant(userId: string, version: number): string {
  const encoded = Buffer.from(JSON.stringify({ userId, version, expiresAt: Date.now() + 10 * 60_000 } satisfies Grant)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}
export function readResetGrant(value: string | undefined): Grant | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const expected = Buffer.from(sign(parts[0]));
  const received = Buffer.from(parts[1]);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  try {
    const grant = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as Grant;
    return grant.userId && Number.isInteger(grant.version) && grant.expiresAt > Date.now() ? grant : null;
  } catch { return null; }
}
export const resetCookie = {
  name: "ghestiroo_reset",
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/api/auth/reset",
  maxAge: 600
};
