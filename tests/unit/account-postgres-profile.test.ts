import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_PROFILE } from "@/app/account/profile-model";
const mocks = vi.hoisted(() => ({ query: vi.fn(), open: vi.fn() }));
vi.mock("@/lib/db", () => ({ getPool: () => ({ query: mocks.query }) }));
vi.mock("node:fs/promises", () => ({ open: mocks.open }));
import { getProfile, persistProfile } from "@/app/account/profile-repository";

beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("PGHOST", "unit-test-host"); });
afterEach(() => vi.unstubAllEnvs());
describe("shared database account profiles", () => {
  it("reads the same stored profile that staff see, ignoring older files", async () => {
    const profile = { ...EMPTY_PROFILE, address: "تهران خیابان آزمون پلاک ۱۲" };
    mocks.query.mockResolvedValue({ rows: [{ profile_data: profile }] });
    expect(await getProfile("account-id")).toEqual({ ...profile, address: "تهران خیابان آزمون پلاک 12" });
    expect(mocks.query.mock.calls[0][1]).toEqual(["account-id"]);
    expect(mocks.open).not.toHaveBeenCalled();
  });
  it("imports legacy fields once and uses a concurrent database edit if present", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [{ profile_data: null }] }).mockResolvedValueOnce({ rows: [{ profile_data: { ...EMPTY_PROFILE, gender: "male" } }] });
    mocks.open.mockRejectedValue(Object.assign(new Error(), { code: "ENOENT" }));
    expect(await getProfile("account-id")).toEqual({ ...EMPTY_PROFILE, gender: "male" });
    expect(mocks.query.mock.calls[1][0]).toContain("COALESCE(profile_data, $2::json)");
  });
  it("writes normalized personal fields without changing authentication data", async () => {
    mocks.query.mockResolvedValue({ rows: [{ id: "account-id" }] });
    expect(await persistProfile("account-id", { ...EMPTY_PROFILE, postalCode: "۰۱۲۳۴۵۶۷۸۹" })).toEqual({ ...EMPTY_PROFILE, postalCode: "0123456789" });
    expect(mocks.query.mock.calls[0][1]).toEqual(["account-id", JSON.stringify({ ...EMPTY_PROFILE, postalCode: "0123456789" })]);
    expect(mocks.query.mock.calls[0][0]).not.toMatch(/password_hash|session_version|last_login_at/);
  });
  it("fails closed without exposing database errors or falling back to stale files", async () => {
    mocks.query.mockRejectedValue(new Error("private database details"));
    await expect(getProfile("account-id")).rejects.toThrow(/^PROFILE_READ_FAILED$/);
    await expect(persistProfile("account-id", EMPTY_PROFILE)).rejects.toThrow(/^PROFILE_WRITE_FAILED$/);
    expect(mocks.open).not.toHaveBeenCalled();
  });
  it("does not recreate a deleted account or accept invalid stored fields", async () => {
    mocks.query.mockResolvedValue({ rows: [] });
    await expect(getProfile("account-id")).rejects.toThrow(/^PROFILE_READ_FAILED$/);
    await expect(persistProfile("account-id", EMPTY_PROFILE)).rejects.toThrow(/^PROFILE_WRITE_FAILED$/);
    mocks.query.mockResolvedValue({ rows: [{ profile_data: { ...EMPTY_PROFILE, nationalId: "123" } }] });
    await expect(getProfile("account-id")).rejects.toThrow(/^PROFILE_READ_FAILED$/);
  });
});
