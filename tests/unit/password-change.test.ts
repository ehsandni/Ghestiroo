import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/lib/user-repository";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  hashPassword: vi.fn(),
  verify: vi.fn(),
  updatePasswordIfVersion: vi.fn(),
  isLoginBlocked: vi.fn(),
  noteLoginFailure: vi.fn(),
  clearLoginFailures: vi.fn()
}));

vi.mock("argon2", async (importOriginal) => {
  const actual = await importOriginal<typeof import("argon2")>();
  return { ...actual, default: { ...actual, verify: mocks.verify }, verify: mocks.verify };
});
vi.mock("@/lib/user-repository", () => ({
  fileUserRepository: { updatePasswordIfVersion: mocks.updatePasswordIfVersion }
}));
vi.mock("@/lib/auth-throttle", () => ({
  isLoginBlocked: mocks.isLoginBlocked,
  noteLoginFailure: mocks.noteLoginFailure,
  clearLoginFailures: mocks.clearLoginFailures
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/auth")>(),
  getCurrentUser: mocks.getCurrentUser,
  hashPassword: mocks.hashPassword
}));

import { POST } from "@/app/api/auth/password/change/route";
import { sessionCookie } from "@/lib/auth";
import { resetCookie } from "@/lib/reset-grant";

const user: User = {
  id: "70a04447-9e23-4e63-8469-cf7d5c05eb50",
  email: "password-change@example.test",
  name: "Password Test",
  passwordHash: "existing-password-hash",
  sessionVersion: 4,
  mfaEnabled: false,
  createdAt: new Date(0).toISOString()
};
const input = {
  currentPassword: "ExistingPassword123",
  password: "ChangedPassword456",
  confirmPassword: "ChangedPassword456",
  expectedUserId: user.id
};
const endpoint = "http://localhost:3100/api/auth/password/change";
const throttleKey = `password-change:${user.id}`;

function request(body: unknown = input, headers: Record<string, string> = {}) {
  return new Request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "http://localhost:3100", ...headers },
    body: JSON.stringify(body)
  });
}

function expectUnchanged(response: Response) {
  expect(mocks.hashPassword).not.toHaveBeenCalled();
  expect(mocks.updatePasswordIfVersion).not.toHaveBeenCalled();
  expect(response.headers.has("set-cookie")).toBe(false);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_ALLOWED_ORIGINS", undefined);
  mocks.getCurrentUser.mockResolvedValue({ ...user });
  mocks.verify.mockResolvedValue(true);
  mocks.hashPassword.mockResolvedValue("replacement-password-hash");
  mocks.isLoginBlocked.mockResolvedValue(false);
  mocks.noteLoginFailure.mockResolvedValue(undefined);
  mocks.clearLoginFailures.mockResolvedValue(undefined);
  mocks.updatePasswordIfVersion.mockResolvedValue({
    ...user, passwordHash: "replacement-password-hash", sessionVersion: 5
  });
});

afterEach(() => vi.unstubAllEnvs());

describe("authenticated password change", () => {
  it("requires a valid current session before verifying or changing a password", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const response = await POST(request());

    expect(response.status).toBe(401);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.isLoginBlocked).not.toHaveBeenCalled();
    expectUnchanged(response);
  });

  it("rejects a form belonging to a different signed-in account", async () => {
    const response = await POST(request({
      ...input, expectedUserId: "517c5875-51bf-4ddd-aadf-8d208685c62e"
    }));

    expect(response.status).toBe(401);
    expect(mocks.verify).not.toHaveBeenCalled();
    expectUnchanged(response);
  });

  it.each([undefined, "", "not-a-uuid", 123])("rejects malformed owner hints: %s", async (expectedUserId) => {
    const response = await POST(request({ ...input, expectedUserId }));

    expect(response.status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
    expectUnchanged(response);
  });

  it.each(["short1", "letterswithoutdigits", "1234567890", `${"a".repeat(128)}1`])("rejects a weak or oversized replacement password: %s", async (password) => {
    const response = await POST(request({ ...input, password, confirmPassword: password }));

    expect(response.status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
    expectUnchanged(response);
  });

  it.each([
    { ...input, currentPassword: "" },
    { ...input, confirmPassword: "DifferentPassword789" },
    { ...input, password: input.currentPassword, confirmPassword: input.currentPassword }
  ])("rejects an empty current password, nonmatching confirmation, or unchanged password", async (body) => {
    const response = await POST(request(body));

    expect(response.status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
    expectUnchanged(response);
  });

  it("accepts the existing shared minimum of eight characters", async () => {
    const response = await POST(request({ ...input, password: "Abcdefg1", confirmPassword: "Abcdefg1" }));

    expect(response.status).toBe(200);
    expect(mocks.hashPassword).toHaveBeenCalledExactlyOnceWith("Abcdefg1");
  });

  it("rejects foreign origins without attempting a password change", async () => {
    const response = await POST(request(input, { Origin: "https://untrusted.example" }));

    expect(response.status).toBe(403);
    expect(mocks.verify).not.toHaveBeenCalled();
    expectUnchanged(response);
  });

  it("rejects non-JSON content types", async () => {
    const response = await POST(request(input, { "Content-Type": "text/plain" }));

    expect(response.status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
    expectUnchanged(response);
  });

  it.each(["{not-json", " ".repeat(8193)])("rejects malformed or oversized raw bodies", async (body) => {
    const response = await POST(new Request(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json" }, body
    }));

    expect(response.status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
    expectUnchanged(response);
  });

  it("blocks excessive attempts before performing expensive password verification", async () => {
    mocks.isLoginBlocked.mockResolvedValue(true);
    const response = await POST(request());

    expect(response.status).toBe(429);
    expect(mocks.isLoginBlocked).toHaveBeenCalledExactlyOnceWith(throttleKey);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.noteLoginFailure).not.toHaveBeenCalled();
    expectUnchanged(response);
  });

  it("counts a wrong current password without changing it or logging the user out", async () => {
    mocks.verify.mockResolvedValue(false);
    const response = await POST(request());

    expect(response.status).toBe(400);
    expect(mocks.verify).toHaveBeenCalledExactlyOnceWith(user.passwordHash, input.currentPassword);
    expect(mocks.noteLoginFailure).toHaveBeenCalledExactlyOnceWith(throttleKey);
    expect(mocks.clearLoginFailures).not.toHaveBeenCalled();
    expectUnchanged(response);
  });

  it("persists only a new hash against the authenticated account's version and expires both cookies", async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.verify).toHaveBeenCalledExactlyOnceWith(user.passwordHash, input.currentPassword);
    expect(mocks.hashPassword).toHaveBeenCalledExactlyOnceWith(input.password);
    expect(mocks.updatePasswordIfVersion).toHaveBeenCalledExactlyOnceWith(user.id, 4, "replacement-password-hash");
    expect(mocks.noteLoginFailure).not.toHaveBeenCalled();
    expect(mocks.clearLoginFailures).toHaveBeenCalledExactlyOnceWith(throttleKey);
    expect(mocks.clearLoginFailures.mock.invocationCallOrder[0]).toBeLessThan(mocks.hashPassword.mock.invocationCallOrder[0]);
    expect(mocks.hashPassword.mock.invocationCallOrder[0]).toBeLessThan(mocks.updatePasswordIfVersion.mock.invocationCallOrder[0]);
    for (const cookie of [sessionCookie, resetCookie]) {
      expect(response.cookies.get(cookie.name)).toMatchObject({
        name: cookie.name, value: "", path: cookie.path,
        httpOnly: true, sameSite: cookie.sameSite, maxAge: 0, expires: new Date(0)
      });
    }
  });

  it("supports legacy accounts without an explicit session version", async () => {
    const { sessionVersion: _sessionVersion, ...legacyUser } = user;
    mocks.getCurrentUser.mockResolvedValue(legacyUser);
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.updatePasswordIfVersion).toHaveBeenCalledExactlyOnceWith(user.id, 0, "replacement-password-hash");
  });

  it("rejects a concurrent password change instead of overwriting the newer version", async () => {
    mocks.updatePasswordIfVersion.mockResolvedValue(null);
    const response = await POST(request());

    expect(response.status).toBe(401);
    expect(mocks.updatePasswordIfVersion).toHaveBeenCalledExactlyOnceWith(user.id, 4, "replacement-password-hash");
    expect(response.headers.has("set-cookie")).toBe(false);
  });

  it.each(["session", "verify", "throttle cleanup", "hash", "save"])("sanitizes a %s failure and never reports successful logout", async (stage) => {
    const failure = new Error("private storage or credential details");
    const operation = {
      session: mocks.getCurrentUser,
      verify: mocks.verify,
      "throttle cleanup": mocks.clearLoginFailures,
      hash: mocks.hashPassword,
      save: mocks.updatePasswordIfVersion
    }[stage];
    operation!.mockRejectedValue(failure);
    const response = await POST(request());
    const result = await response.json();

    expect(response.status).toBe(500);
    expect(result).toEqual({ error: expect.any(String) });
    expect(result.error).not.toContain(failure.message);
    expect(response.headers.has("set-cookie")).toBe(false);
    if (stage !== "save") expect(mocks.updatePasswordIfVersion).not.toHaveBeenCalled();
  });

  it("maps repository unavailability to a retryable service error without leaking details", async () => {
    mocks.updatePasswordIfVersion.mockRejectedValue(new Error("USER_REPOSITORY_UNAVAILABLE"));
    const response = await POST(request());
    const result = await response.json();

    expect(response.status).toBe(503);
    expect(result).toEqual({ error: expect.any(String) });
    expect(result.error).not.toContain("USER_REPOSITORY_UNAVAILABLE");
    expect(response.headers.has("set-cookie")).toBe(false);
  });
});
