import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User, UserRepository } from "@/lib/user-repository";

const fs = vi.hoisted(() => ({
  mkdir: vi.fn(), readFile: vi.fn(), writeFile: vi.fn(), rename: vi.fn()
}));
// Exercise the real repository/write queue using an in-memory file only.
vi.mock("node:fs/promises", () => fs);
vi.mock("@/lib/postgres-user-repository", () => ({ postgresUserRepository: {} }));

const originalUser: User = {
  id: "630f7df2-ea29-4fb8-801b-8bf74f55a6a4",
  email: "version-test@example.test",
  name: "Version Test",
  passwordHash: "old-password-hash",
  sessionVersion: 3,
  mfaEnabled: false,
  createdAt: new Date(0).toISOString()
};

let repository: UserRepository;
let store: { users: User[]; loginEvents?: { id: string; userId: string; occurredAt: string }[] };

beforeEach(async () => {
  vi.resetAllMocks();
  vi.resetModules();
  vi.stubEnv("PGHOST", undefined);
  vi.stubEnv("DATABASE_URL", undefined);
  store = { users: [{ ...originalUser }] };
  let staged = "";
  fs.readFile.mockImplementation(async () => JSON.stringify(store));
  fs.mkdir.mockResolvedValue(undefined);
  fs.writeFile.mockImplementation(async (_path: string, content: string) => { staged = content; });
  fs.rename.mockImplementation(async () => { store = JSON.parse(staged); });
  repository = (await import("@/lib/user-repository")).fileUserRepository;
});

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("file user repository session-version guard", () => {
  it("records each successful login once and expires events without losing the latest account login", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-08T10:00:00Z"));
    await repository.recordLogin(originalUser.id, 3);
    vi.setSystemTime(new Date("2026-10-08T11:00:00Z"));
    await repository.recordLogin(originalUser.id, 3);
    expect(store.loginEvents).toHaveLength(2);
    expect(new Set(store.loginEvents!.map(event => event.id)).size).toBe(2);
    await repository.recordLogin(originalUser.id, 2);
    expect(store.loginEvents).toHaveLength(2);
    vi.setSystemTime(new Date("2026-10-16T11:00:00Z"));
    await repository.updateEmailIfVersion(originalUser.id, 3, "changed@example.test");
    expect(store.loginEvents).toHaveLength(0);
    expect(store.users[0].lastLoginAt).toBe("2026-10-08T11:00:00.000Z");
  });
  it("requires and preserves both name inputs when creating an account", async () => {
    const input = { ...originalUser, id: "new-user", email: "new@example.test", firstName: " محمد رضا ", lastName: " آل احمد " };
    expect(await repository.create(input)).toMatchObject({ name: "محمد رضا آل احمد", firstName: "محمد رضا", lastName: "آل احمد" });
    expect(await repository.findById(input.id)).toMatchObject({ firstName: "محمد رضا", lastName: "آل احمد" });
    fs.writeFile.mockClear();
    await expect(repository.create({ ...input, id: "incomplete", lastName: undefined as unknown as string })).rejects.toThrow("REGISTRATION_NAMES_REQUIRED");
    expect(fs.writeFile).not.toHaveBeenCalled();
  });
  it("keeps last-login metadata through concurrent MFA and password edits", async () => {
    expect(await repository.recordLogin(originalUser.id, 2)).toBeNull();
    expect(fs.writeFile).not.toHaveBeenCalled();
    const loggedIn = await repository.recordLogin(originalUser.id, 3);
    expect(loggedIn?.lastLoginAt).toEqual(expect.any(String));
    await repository.update({ ...originalUser, mfaEnabled: true });
    await repository.updatePasswordIfVersion(originalUser.id, 3, "new-hash");
    expect(await repository.findById(originalUser.id)).toMatchObject({ lastLoginAt: loggedIn!.lastLoginAt, createdAt: originalUser.createdAt, mfaEnabled: true, passwordHash: "new-hash" });
  });
  it("rejects a stale MFA update after changing the password, preserving the new hash and session version", async () => {
    const stale = { ...originalUser, mfaEnabled: true, mfaSecret: "encrypted-mfa-secret" };
    expect(await repository.updatePasswordIfVersion(originalUser.id, 3, "new-password-hash"))
      .toMatchObject({ passwordHash: "new-password-hash", sessionVersion: 4 });

    await expect(repository.update(stale)).rejects.toThrow(/^USER_VERSION_CONFLICT$/);

    expect(await repository.findById(originalUser.id)).toMatchObject({
      passwordHash: "new-password-hash", sessionVersion: 4, mfaEnabled: false
    });
    expect(fs.writeFile).toHaveBeenCalledOnce();
    expect(fs.rename).toHaveBeenCalledOnce();
  });

  it("performs the version check inside the shared write queue for overlapping writes", async () => {
    const results = await Promise.allSettled([
      repository.updatePasswordIfVersion(originalUser.id, 3, "new-password-hash"),
      repository.update({ ...originalUser, mfaEnabled: true })
    ]);

    expect(results[0]).toMatchObject({ status: "fulfilled", value: { sessionVersion: 4 } });
    expect(results[1]).toMatchObject({ status: "rejected", reason: new Error("USER_VERSION_CONFLICT") });
    expect(store.users[0]).toMatchObject({ passwordHash: "new-password-hash", sessionVersion: 4, mfaEnabled: false });
    expect(fs.writeFile).toHaveBeenCalledOnce();
  });

  it("retains MFA changes made first when the following password change advances the version", async () => {
    await repository.update({ ...originalUser, mfaEnabled: true, mfaSecret: "encrypted-mfa-secret" });
    const updated = await repository.updatePasswordIfVersion(originalUser.id, 3, "new-password-hash");

    expect(updated).toMatchObject({
      passwordHash: "new-password-hash", sessionVersion: 4,
      mfaEnabled: true, mfaSecret: "encrypted-mfa-secret"
    });
    expect(fs.writeFile).toHaveBeenCalledTimes(2);
  });

  it("allows a fresh update after a stale update has failed", async () => {
    await repository.updatePasswordIfVersion(originalUser.id, 3, "new-password-hash");
    await expect(repository.update({ ...originalUser, mfaEnabled: true })).rejects.toThrow("USER_VERSION_CONFLICT");
    const fresh = await repository.findById(originalUser.id);
    expect(fresh).not.toBeNull();
    await repository.update({ ...fresh!, mfaEnabled: true, mfaSecret: "encrypted-mfa-secret" });

    expect(store.users[0]).toMatchObject({ passwordHash: "new-password-hash", sessionVersion: 4, mfaEnabled: true });
    expect(fs.writeFile).toHaveBeenCalledTimes(2);
  });

  it("treats an omitted legacy version as zero but rejects it after the password version advances", async () => {
    const { sessionVersion: _sessionVersion, ...legacyUser } = originalUser;
    store = { users: [legacyUser] };
    await expect(repository.update({ ...legacyUser, mfaEnabled: true })).resolves.toMatchObject({ mfaEnabled: true });
    await repository.updatePasswordIfVersion(originalUser.id, 0, "new-password-hash");
    await expect(repository.update(legacyUser)).rejects.toThrow("USER_VERSION_CONFLICT");

    expect(store.users[0]).toMatchObject({ passwordHash: "new-password-hash", sessionVersion: 1, mfaEnabled: true });
    expect(fs.writeFile).toHaveBeenCalledTimes(2);
  });

  it("does not write when the user no longer exists", async () => {
    store = { users: [] };
    await expect(repository.update(originalUser)).rejects.toThrow(/^USER_NOT_FOUND$/);
    expect(fs.writeFile).not.toHaveBeenCalled();
    expect(fs.rename).not.toHaveBeenCalled();
  });

  it("changes normalized email and advances the version without overwriting password, MFA or phone", async () => {
    store.users[0] = { ...originalUser, phone: "09123456789", mfaEnabled: true, mfaSecret: "encrypted-secret" };
    expect(await repository.updateEmailIfVersion(originalUser.id, 3, " NEW@Example.test ")).toEqual({
      ...store.users[0], email: "new@example.test", sessionVersion: 4
    });
    expect(store.users[0]).toMatchObject({ passwordHash: "old-password-hash", phone: "09123456789", mfaEnabled: true, mfaSecret: "encrypted-secret", email: "new@example.test", sessionVersion: 4 });
    expect(await repository.findByEmail(originalUser.email)).toBeNull();
    expect(await repository.findByEmail("new@example.test")).toMatchObject({ id: originalUser.id });
  });

  it("allows exactly one email/password mutation with the same session version", async () => {
    const results = await Promise.all([
      repository.updateEmailIfVersion(originalUser.id, 3, "new@example.test"),
      repository.updatePasswordIfVersion(originalUser.id, 3, "new-password-hash")
    ]);
    expect(results[0]).toMatchObject({ email: "new@example.test", sessionVersion: 4 });
    expect(results[1]).toBeNull();
    await expect(repository.update({ ...originalUser, mfaEnabled: true })).rejects.toThrow("USER_VERSION_CONFLICT");
    expect(fs.writeFile).toHaveBeenCalledOnce();
  });

  it("rejects a duplicate email case-insensitively without writing or advancing the version", async () => {
    store.users.push({ ...originalUser, id: "another-owner", email: "Other@Example.test" });
    await expect(repository.updateEmailIfVersion(originalUser.id, 3, " OTHER@example.test ")).rejects.toThrow("EMAIL_EXISTS");
    expect(store.users[0]).toEqual(originalUser);
    expect(fs.writeFile).not.toHaveBeenCalled();
    expect(await repository.updateEmailIfVersion(originalUser.id, 3, "available@example.test")).toMatchObject({ sessionVersion: 4 });
  });

  it.each(["stale", "missing"])("does not write email for a %s owner snapshot", async (kind) => {
    if (kind === "missing") store.users = [];
    expect(await repository.updateEmailIfVersion(originalUser.id, 2, "new@example.test")).toBeNull();
    expect(fs.writeFile).not.toHaveBeenCalled();
  });
});
