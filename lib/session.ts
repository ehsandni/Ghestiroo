import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { appConfig, sessionSecret } from "@/lib/config";

export type SessionPayload = {
  userId: string;
  version: number;
  expiresAt: number;
};

const SESSION_TTL_SECONDS = 60 * 60 * 24;

function encode(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(payload: string): string {
  return createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

export function createSession(user: Pick<SessionPayload, "userId" | "version">): {
  value: string;
  payload: SessionPayload;
} {
  const payload: SessionPayload = {
    ...user,
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  };
  const encodedPayload = encode(JSON.stringify(payload));
  return { value: `${encodedPayload}.${sign(encodedPayload)}`, payload };
}

export function readSession(value: string | undefined): SessionPayload | null {
  if (!value) return null;
  const [encodedPayload, receivedSignature, ...rest] = value.split(".");
  if (!encodedPayload || !receivedSignature || rest.length) return null;

  const expectedSignature = sign(encodedPayload);
  const received = Buffer.from(receivedSignature);
  const expected = Buffer.from(expectedSignature);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;

  try {
    const payload = JSON.parse(decode(encodedPayload)) as SessionPayload;
    if (!payload.userId || payload.expiresAt <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export const sessionCookie = {
  name: appConfig.sessionCookieName,
  maxAge: SESSION_TTL_SECONDS,
  httpOnly: true,
  sameSite: "lax" as const,
  secure: appConfig.secureCookies,
  path: "/"
};
