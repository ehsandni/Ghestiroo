import { createHash } from "node:crypto";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_PROFILE, type Profile } from "@/app/account/profile-model";

const fs = vi.hoisted(() => ({
  mkdir: vi.fn(), open: vi.fn(), rename: vi.fn(), unlink: vi.fn(), writeFile: vi.fn(),
  stat: vi.fn(), readFile: vi.fn(), close: vi.fn()
}));
// No real filesystem, accounts, database or SMS provider is accessed by these tests.
vi.mock("node:fs/promises", () => ({ mkdir: fs.mkdir, open: fs.open, rename: fs.rename, unlink: fs.unlink, writeFile: fs.writeFile }));
import { getProfile, persistProfile } from "@/app/account/profile-repository";

const profile: Profile = {
  address: "تهران، خیابان نمونه، پلاک 12", postalCode: "0123456789",
  birthDate: "1375/06/15", gender: "female", nationalId: "0012345679"
};
const storeDirectory = join(process.cwd(), "data", "account-profiles");
const pathFor = (userId: string) => join(storeDirectory, `${createHash("sha256").update(userId).digest("hex")}.json`);

beforeEach(() => {
  vi.resetAllMocks();
  fs.mkdir.mockResolvedValue(undefined);
  fs.rename.mockResolvedValue(undefined);
  fs.unlink.mockResolvedValue(undefined);
  fs.writeFile.mockResolvedValue(undefined);
  fs.close.mockResolvedValue(undefined);
  fs.stat.mockResolvedValue({ isFile: () => true, size: 500 });
  fs.readFile.mockResolvedValue(JSON.stringify({ version: 1, profile }));
  fs.open.mockResolvedValue({ stat: fs.stat, readFile: fs.readFile, close: fs.close });
});

describe("account profile file repository", () => {
  it("returns a fresh blank profile only for a missing file", async () => {
    fs.open.mockRejectedValue(Object.assign(new Error("missing"), { code: "ENOENT" }));
    const blank = await getProfile("account-a");
    expect(blank).toEqual(EMPTY_PROFILE);
    expect(blank).not.toBe(EMPTY_PROFILE);
    expect(fs.close).not.toHaveBeenCalled();
  });

  it("sanitizes read failures other than missing files", async () => {
    fs.open.mockRejectedValue(Object.assign(new Error("private filesystem details"), { code: "EACCES" }));
    await expect(getProfile("account-a")).rejects.toThrow(/^PROFILE_READ_FAILED$/);
  });

  it("validates stored records and closes successful reads", async () => {
    expect(await getProfile("account-a")).toEqual(profile);
    expect(fs.open).toHaveBeenCalledExactlyOnceWith(pathFor("account-a"), "r");
    expect(fs.readFile).toHaveBeenCalledExactlyOnceWith("utf8");
    expect(fs.close).toHaveBeenCalledOnce();
  });

  it("preserves a legacy profile while asking the owner to reselect gender", async () => {
    fs.readFile.mockResolvedValue(JSON.stringify({ version: 1, profile: { ...profile, gender: "other" } }));
    expect(await getProfile("account-a")).toEqual({ ...profile, gender: "" });
    expect(fs.writeFile).not.toHaveBeenCalled();
    expect(fs.close).toHaveBeenCalledOnce();
  });

  it.each(["not JSON", "null", "[]", "{}", JSON.stringify({ version: 2, profile }), JSON.stringify({ version: 1, profile: { ...profile, nationalId: "123" } })])("fails closed for corrupt or invalid storage", async (contents) => {
    fs.readFile.mockResolvedValue(contents);
    await expect(getProfile("account-a")).rejects.toThrow(/^PROFILE_READ_FAILED$/);
    expect(fs.close).toHaveBeenCalledOnce();
  });

  it.each(["oversized", "not-file"])("rejects %s storage before reading the body", async (kind) => {
    fs.stat.mockResolvedValue({ isFile: () => kind !== "not-file", size: kind === "oversized" ? 8193 : 100 });
    await expect(getProfile("account-a")).rejects.toThrow(/^PROFILE_READ_FAILED$/);
    expect(fs.readFile).not.toHaveBeenCalled();
    expect(fs.close).toHaveBeenCalledOnce();
  });

  it("closes the handle after stat or read failures", async () => {
    fs.stat.mockRejectedValue(new Error("stat failure"));
    await expect(getProfile("account-a")).rejects.toThrow(/^PROFILE_READ_FAILED$/);
    expect(fs.close).toHaveBeenCalledOnce();
  });

  it("isolates accounts and hashes even path-like owner IDs", async () => {
    await getProfile("../account-a");
    await getProfile("account-b");
    expect(fs.open.mock.calls).toEqual([[pathFor("../account-a"), "r"], [pathFor("account-b"), "r"]]);
    expect(pathFor("../account-a")).not.toBe(pathFor("account-b"));
  });

  it.each(["", "x".repeat(201)])("rejects invalid owners without touching storage", async (owner) => {
    await expect(getProfile(owner)).rejects.toThrow("INVALID_PROFILE_OWNER");
    await expect(persistProfile(owner, profile)).rejects.toThrow("INVALID_PROFILE_OWNER");
    expect(fs.open).not.toHaveBeenCalled();
    expect(fs.mkdir).not.toHaveBeenCalled();
  });

  it("rejects invalid populated fields before creating a directory or file", async () => {
    await expect(persistProfile("account-a", { ...profile, nationalId: "0012345678" })).rejects.toThrow("INVALID_PROFILE");
    expect(fs.mkdir).not.toHaveBeenCalled();
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  it("writes normalized fields atomically with restricted file permissions", async () => {
    expect(await persistProfile("account-a", { ...profile, postalCode: "۰۱۲۳۴۵۶۷۸۹" })).toEqual(profile);
    expect(fs.mkdir).toHaveBeenCalledExactlyOnceWith(storeDirectory, { recursive: true, mode: 0o700 });
    const [temporaryPath, contents, options] = fs.writeFile.mock.calls[0];
    expect(temporaryPath).toMatch(/\.json\.[\da-f-]+\.tmp$/);
    expect(temporaryPath.startsWith(pathFor("account-a"))).toBe(true);
    expect(options).toEqual({ encoding: "utf8", mode: 0o600, flag: "wx" });
    expect(JSON.parse(contents)).toMatchObject({ version: 1, updatedAt: expect.any(String), profile });
    expect(fs.rename).toHaveBeenCalledExactlyOnceWith(temporaryPath, pathFor("account-a"));
    expect(fs.unlink).toHaveBeenCalledExactlyOnceWith(temporaryPath);
    expect(fs.writeFile.mock.invocationCallOrder[0]).toBeLessThan(fs.rename.mock.invocationCallOrder[0]);
  });

  it.each(["write", "rename"])("cleans only its own temporary file after a %s failure", async (kind) => {
    (kind === "write" ? fs.writeFile : fs.rename).mockRejectedValue(new Error("write failure"));
    await expect(persistProfile("account-a", profile)).rejects.toThrow("write failure");
    const temporaryPath = fs.writeFile.mock.calls[0][0];
    expect(fs.unlink).toHaveBeenCalledExactlyOnceWith(temporaryPath);
    expect(temporaryPath).not.toBe(pathFor("account-a"));
    if (kind === "write") expect(fs.rename).not.toHaveBeenCalled();
  });

  it("does not fail a successful atomic write when cleanup finds no temporary file", async () => {
    fs.unlink.mockRejectedValue(Object.assign(new Error("already renamed"), { code: "ENOENT" }));
    expect(await persistProfile("account-a", EMPTY_PROFILE)).toEqual(EMPTY_PROFILE);
  });
});
