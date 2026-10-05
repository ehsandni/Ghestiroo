import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/lib/user-repository";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(), verify: vi.fn(), cookies: vi.fn(), deleteCookie: vi.fn(),
  updateEmailIfVersion: vi.fn(), isLoginBlocked: vi.fn(), noteLoginFailure: vi.fn(), clearLoginFailures: vi.fn()
}));
vi.mock("argon2", () => ({ default: { verify: mocks.verify } }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser, sessionCookie: { name: "test-session" } }));
vi.mock("@/lib/reset-grant", () => ({ resetCookie: { name: "test-reset" } }));
vi.mock("@/lib/user-repository", () => ({ fileUserRepository: { updateEmailIfVersion: mocks.updateEmailIfVersion } }));
vi.mock("@/lib/auth-throttle", () => ({ isLoginBlocked: mocks.isLoginBlocked, noteLoginFailure: mocks.noteLoginFailure, clearLoginFailures: mocks.clearLoginFailures }));

import { changeAccountEmail } from "@/app/account/email-actions";
import { emailChangeSchema } from "@/app/account/email-model";

const user: User = {
  id: "70a04447-9e23-4e63-8469-cf7d5c05eb50", email: "original@example.test", name: "Email Test",
  passwordHash: "stored-password-hash", sessionVersion: 4, mfaEnabled: false, createdAt: new Date(0).toISOString()
};
const throttleKey = `email-change:${user.id}`;
function input(email = "new@example.test", password = "ExistingPassword123") {
  const form = new FormData();
  form.set("email", email); form.set("currentPassword", password);
  return form;
}
function unchanged() {
  expect(mocks.updateEmailIfVersion).not.toHaveBeenCalled();
  expect(mocks.deleteCookie).not.toHaveBeenCalled();
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.getCurrentUser.mockResolvedValue({ ...user });
  mocks.verify.mockResolvedValue(true);
  mocks.isLoginBlocked.mockResolvedValue(false);
  mocks.noteLoginFailure.mockResolvedValue(undefined);
  mocks.clearLoginFailures.mockResolvedValue(undefined);
  mocks.cookies.mockResolvedValue({ delete: mocks.deleteCookie });
  mocks.updateEmailIfVersion.mockResolvedValue({ ...user, email: "new@example.test", sessionVersion: 5 });
});

describe("account email change", () => {
  it("normalizes email without trimming or persisting the password", () => {
    expect(emailChangeSchema.parse({ email: " NEW@Example.test ", currentPassword: "  password123  " })).toEqual({ email: "new@example.test", currentPassword: "  password123  " });
  });

  it("requires an authenticated owner", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    expect(await changeAccountEmail(input(), user.id)).toMatchObject({ status: "unauthenticated" });
    expect(mocks.verify).not.toHaveBeenCalled(); unchanged();
  });

  it.each(["different-owner", "", undefined, 42])("rejects stale or malformed owner %s", async (owner) => {
    expect(await changeAccountEmail(input(), owner as string)).toMatchObject({ status: "unauthenticated" });
    expect(mocks.verify).not.toHaveBeenCalled(); unchanged();
  });

  it("rejects object payloads rather than accepting logged action arguments", async () => {
    expect(await changeAccountEmail({ email: "new@example.test" } as unknown as FormData, user.id)).toMatchObject({ status: "invalid" });
    unchanged();
  });

  it.each(["duplicate", "unknown", "file", "missing"])("rejects %s FormData fields", async (kind) => {
    const form = input();
    if (kind === "duplicate") form.append("email", "second@example.test");
    if (kind === "unknown") form.set("sessionVersion", "0");
    if (kind === "file") form.set("email", new Blob(["not-email"]), "email.txt");
    if (kind === "missing") form.delete("email");
    expect(await changeAccountEmail(form, user.id)).toMatchObject({ status: "invalid" });
    expect(mocks.verify).not.toHaveBeenCalled(); unchanged();
  });

  it.each(["not-an-email", "a@", "a".repeat(255) + "@example.test"])("rejects invalid email %s", async (email) => {
    expect(await changeAccountEmail(input(email), user.id)).toMatchObject({ status: "invalid", errors: { email: expect.any(String) } });
    unchanged();
  });

  it.each(["", "p".repeat(129)])("rejects empty or oversized current password", async (password) => {
    expect(await changeAccountEmail(input("new@example.test", password), user.id)).toMatchObject({ status: "invalid", errors: { currentPassword: expect.any(String) } });
    unchanged();
  });

  it("treats an unchanged normalized email as a no-op without logout", async () => {
    expect(await changeAccountEmail(input(" ORIGINAL@Example.test "), user.id)).toEqual({ status: "unchanged" });
    expect(mocks.verify).not.toHaveBeenCalled(); unchanged();
  });

  it("checks rate limiting before verifying the password", async () => {
    mocks.isLoginBlocked.mockResolvedValue(true);
    expect(await changeAccountEmail(input(), user.id)).toMatchObject({ status: "error" });
    expect(mocks.isLoginBlocked).toHaveBeenCalledExactlyOnceWith(throttleKey);
    expect(mocks.verify).not.toHaveBeenCalled(); unchanged();
  });

  it("rejects a wrong current password and records the account-specific failure", async () => {
    mocks.verify.mockResolvedValue(false);
    expect(await changeAccountEmail(input(), user.id)).toMatchObject({ status: "invalid", errors: { currentPassword: expect.any(String) } });
    expect(mocks.verify).toHaveBeenCalledExactlyOnceWith(user.passwordHash, "ExistingPassword123");
    expect(mocks.noteLoginFailure).toHaveBeenCalledExactlyOnceWith(throttleKey);
    expect(mocks.clearLoginFailures).not.toHaveBeenCalled(); unchanged();
  });

  it("atomically updates only the current owner and then expires session and reset cookies", async () => {
    expect(await changeAccountEmail(input(" NEW@Example.test "), user.id)).toEqual({ status: "signed_out" });
    expect(mocks.clearLoginFailures).toHaveBeenCalledExactlyOnceWith(throttleKey);
    expect(mocks.updateEmailIfVersion).toHaveBeenCalledExactlyOnceWith(user.id, 4, "new@example.test");
    expect(mocks.deleteCookie.mock.calls).toEqual([["test-session"], ["test-reset"]]);
    expect(mocks.cookies.mock.invocationCallOrder[0]).toBeLessThan(mocks.updateEmailIfVersion.mock.invocationCallOrder[0]);
    expect(mocks.clearLoginFailures.mock.invocationCallOrder[0]).toBeLessThan(mocks.updateEmailIfVersion.mock.invocationCallOrder[0]);
    expect(mocks.updateEmailIfVersion.mock.invocationCallOrder[0]).toBeLessThan(mocks.deleteCookie.mock.invocationCallOrder[0]);
  });

  it("uses version zero for legacy accounts", async () => {
    mocks.getCurrentUser.mockResolvedValue({ ...user, sessionVersion: undefined });
    expect(await changeAccountEmail(input(), user.id)).toEqual({ status: "signed_out" });
    expect(mocks.updateEmailIfVersion).toHaveBeenCalledExactlyOnceWith(user.id, 0, "new@example.test");
  });

  it("does not delete the active account's cookies on a concurrent identity change", async () => {
    mocks.updateEmailIfVersion.mockResolvedValue(null);
    expect(await changeAccountEmail(input(), user.id)).toMatchObject({ status: "unauthenticated" });
    expect(mocks.deleteCookie).not.toHaveBeenCalled();
  });

  it("reports a duplicate email without changing the session", async () => {
    mocks.updateEmailIfVersion.mockRejectedValue(new Error("EMAIL_EXISTS"));
    expect(await changeAccountEmail(input(), user.id)).toMatchObject({ status: "invalid", errors: { email: expect.any(String) } });
    expect(mocks.deleteCookie).not.toHaveBeenCalled();
  });

  it.each(["auth", "throttle", "verify", "cookies", "clear"] as const)("does not change email if fallible %s setup fails", async (kind) => {
    const mock = { auth: mocks.getCurrentUser, throttle: mocks.isLoginBlocked, verify: mocks.verify, cookies: mocks.cookies, clear: mocks.clearLoginFailures }[kind];
    mock.mockRejectedValue(new Error("private credentials and user fields"));
    const result = await changeAccountEmail(input(), user.id);
    expect(result).toMatchObject({ status: "error", message: expect.any(String) });
    expect(JSON.stringify(result)).not.toContain("private credentials"); unchanged();
  });

  it("sanitizes repository errors without expiring the unchanged session", async () => {
    mocks.updateEmailIfVersion.mockRejectedValue(new Error("private rejected row"));
    const result = await changeAccountEmail(input(), user.id);
    expect(result).toMatchObject({ status: "error" });
    expect(JSON.stringify(result)).not.toContain("private rejected row");
    expect(mocks.deleteCookie).not.toHaveBeenCalled();
  });
});
