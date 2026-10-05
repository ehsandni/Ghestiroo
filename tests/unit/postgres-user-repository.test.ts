import { describe, expect, it, vi } from "vitest";
import { PostgresUserRepository, type User } from "@/lib/postgres-user-repository";

describe("database SMS login lookup", () => {
  it("looks up the registered phone using a parameterized query", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ id: "user-id", email: "test@example.com", name: "Test", phone: "09123456789", password_hash: "hash", session_version: 0, mfa_secret: null, mfa_enabled: false, created_at: new Date(0) }] });
    const repository = new PostgresUserRepository({ query });
    expect((await repository.findByPhone("09123456789"))?.phone).toBe("09123456789");
    expect(query.mock.calls[0][1]).toEqual(["09123456789"]);
  });
  it("does not expose database errors", async () => {
    const query = vi.fn().mockRejectedValue(new Error("private credentials"));
    await expect(new PostgresUserRepository({ query }).findByPhone("09123456789")).rejects.toThrow("USER_REPOSITORY_UNAVAILABLE");
  });
});

describe("database user update session-version guard", () => {
  const user: User = {
    id: "8ad0e677-3c7e-4b24-a1f3-9ce19c95bd32",
    email: "version@example.test", name: "Version Test",
    passwordHash: "current-hash", sessionVersion: 4,
    mfaEnabled: true, mfaSecret: "encrypted-secret", createdAt: new Date(0).toISOString()
  };
  const row = {
    id: user.id, email: user.email, name: user.name, phone: null,
    password_hash: user.passwordHash, session_version: user.sessionVersion,
    mfa_secret: user.mfaSecret, mfa_enabled: true, created_at: new Date(0)
  };

  it("requires the stored version in the same parameterized update that saves MFA", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [row] });
    expect(await new PostgresUserRepository({ query }).update(user)).toEqual(user);

    const [statement, parameters] = query.mock.calls[0];
    expect(statement).toMatch(/WHERE id = \$1 AND session_version = \$6 RETURNING/);
    expect(parameters).toEqual([
      user.id, user.email, user.name, null, user.passwordHash, 4,
      user.mfaSecret, true, user.createdAt
    ]);
    expect(query).toHaveBeenCalledOnce();
  });

  it("rejects stale or deleted snapshots when the guarded update returns no row", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    await expect(new PostgresUserRepository({ query }).update(user)).rejects.toThrow(/^USER_VERSION_CONFLICT$/);
    expect(query).toHaveBeenCalledOnce();
  });

  it("uses version zero for legacy user snapshots", async () => {
    const { sessionVersion: _sessionVersion, ...legacy } = user;
    const query = vi.fn().mockResolvedValue({ rows: [{ ...row, session_version: 0 }] });
    expect(await new PostgresUserRepository({ query }).update(legacy)).toMatchObject({ sessionVersion: 0 });
    expect(query.mock.calls[0][1][5]).toBe(0);
  });

  it("does not expose database details for update failures", async () => {
    const query = vi.fn().mockRejectedValue(new Error("private row: password_hash and mfa_secret"));
    await expect(new PostgresUserRepository({ query }).update(user)).rejects.toThrow(/^USER_REPOSITORY_UNAVAILABLE$/);
  });

  it("atomically changes email and increments the session version in a parameterized query", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ ...row, email: "new@example.test", session_version: 5 }] });
    expect(await new PostgresUserRepository({ query }).updateEmailIfVersion(user.id, 4, " NEW@Example.test ")).toEqual({ ...user, email: "new@example.test", sessionVersion: 5 });
    const [statement, parameters] = query.mock.calls[0];
    expect(statement).toMatch(/SET email = \$3, session_version = session_version \+ 1\s+WHERE id = \$1 AND session_version = \$2 RETURNING/);
    expect(parameters).toEqual([user.id, 4, "new@example.test"]);
    expect(statement).not.toMatch(/SET password_hash|SET mfa_secret/);
  });

  it("returns no mutation for stale or deleted email owners", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    expect(await new PostgresUserRepository({ query }).updateEmailIfVersion(user.id, 3, "new@example.test")).toBeNull();
  });

  it("does not query PostgreSQL for malformed email owner IDs", async () => {
    const query = vi.fn();
    expect(await new PostgresUserRepository({ query }).updateEmailIfVersion("not-a-uuid", 4, "new@example.test")).toBeNull();
    expect(query).not.toHaveBeenCalled();
  });

  it("maps email conflicts to field feedback and sanitizes other database failures", async () => {
    const query = vi.fn().mockRejectedValue({ code: "23505", constraint: "users_email_key", detail: "private rejected row" });
    const repository = new PostgresUserRepository({ query });
    await expect(repository.updateEmailIfVersion(user.id, 4, "new@example.test")).rejects.toThrow(/^EMAIL_EXISTS$/);
    query.mockRejectedValue(new Error("private database details"));
    await expect(repository.updateEmailIfVersion(user.id, 4, "new@example.test")).rejects.toThrow(/^USER_REPOSITORY_UNAVAILABLE$/);
  });
});
