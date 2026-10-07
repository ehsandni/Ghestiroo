import { afterEach, expect, it, vi } from "vitest";
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
it("keeps secure cookies as the production default", async () => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("AUTH_SECURE_COOKIES", undefined); vi.resetModules();
  expect((await import("@/lib/session")).sessionCookie.secure).toBe(true);
  expect((await import("@/lib/reset-grant")).resetCookie.secure).toBe(true);
});
it("explicitly supports HTTP LAN sessions for both login and password reset", async () => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("AUTH_SECURE_COOKIES", "false"); vi.resetModules();
  expect((await import("@/lib/session")).sessionCookie.secure).toBe(false);
  expect((await import("@/lib/reset-grant")).resetCookie.secure).toBe(false);
});
