import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSession, readSession, sessionCookie } from "@/lib/session";

describe("signed sessions", () => {
  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", "unit-test-session-secret-with-at-least-32-chars");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-29T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("recovers a valid user and sets an HttpOnly cookie", () => {
    const session = createSession({ userId: "user-123", version: 0 });

    expect(readSession(session.value)).toEqual(session.payload);
    expect(session.payload.expiresAt).toBe(Math.floor(Date.now() / 1000) + 24 * 60 * 60);
    expect(sessionCookie).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });

  it("rejects tampered, malformed, and expired cookies", () => {
    const { value } = createSession({ userId: "user-123", version: 0 });
    const [payload, signature] = value.split(".");
    const changedPayload = Buffer.from(JSON.stringify({ userId: "other", expiresAt: Date.now() })).toString("base64url");

    expect(readSession(`${changedPayload}.${signature}`)).toBeNull();
    expect(readSession(`${payload}.${signature}x`)).toBeNull();
    expect(readSession(`${value}.extra`)).toBeNull();
    expect(readSession(undefined)).toBeNull();

    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(readSession(value)).toBeNull();
  });
});
