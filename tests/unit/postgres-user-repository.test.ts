import { describe, expect, it, vi } from "vitest";
import { PostgresUserRepository } from "@/lib/postgres-user-repository";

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
