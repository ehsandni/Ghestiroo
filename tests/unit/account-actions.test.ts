import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_PROFILE, PROFILE_FIELDS, type Profile } from "@/app/account/profile-model";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(), getProfile: vi.fn(), persistProfile: vi.fn()
}));
vi.mock("@/lib/auth", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/app/account/profile-repository", () => ({ getProfile: mocks.getProfile, persistProfile: mocks.persistProfile }));

import { checkPurchaseEligibility, saveProfile } from "@/app/account/actions";

const profile: Profile = {
  address: "تهران، خیابان نمونه، پلاک 12", postalCode: "0123456789",
  birthDate: "1375/06/15", gender: "female", nationalId: "0012345679"
};
function form(values: Profile = profile): FormData {
  const input = new FormData();
  for (const [key, value] of Object.entries(values)) input.set(key, value);
  return input;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getCurrentUser.mockResolvedValue({ id: "account-a" });
  mocks.getProfile.mockResolvedValue({ ...EMPTY_PROFILE });
  mocks.persistProfile.mockImplementation(async (_userId: string, value: Profile) => value);
});

describe("saveProfile authorization and validation", () => {
  it("rejects guests before reading or writing any profile", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    expect(await saveProfile(form(), "account-a")).toMatchObject({ status: "unauthenticated" });
    expect(mocks.persistProfile).not.toHaveBeenCalled();
    expect(mocks.getProfile).not.toHaveBeenCalled();
  });

  it.each(["account-b", "", undefined, 42])("rejects a stale or malformed owner hint %s", async (expectedOwner) => {
    expect(await saveProfile(form(), expectedOwner as string)).toMatchObject({ status: "unauthenticated" });
    expect(mocks.persistProfile).not.toHaveBeenCalled();
  });

  it("rejects plain-object payloads", async () => {
    expect(await saveProfile(profile as unknown as FormData, "account-a")).toMatchObject({ status: "invalid" });
    expect(mocks.persistProfile).not.toHaveBeenCalled();
  });

  it.each(["duplicate", "unknown", "file", "missing"])("rejects %s fields in FormData", async (caseName) => {
    const input = form();
    if (caseName === "duplicate") input.append("address", profile.address);
    if (caseName === "unknown") input.set("userId", "account-b");
    if (caseName === "file") input.set("address", new Blob(["not an address"]), "address.txt");
    if (caseName === "missing") input.delete("address");
    expect(await saveProfile(input, "account-a")).toMatchObject({ status: "invalid" });
    expect(mocks.persistProfile).not.toHaveBeenCalled();
  });

  it("rejects invalid populated fields even in an otherwise blank draft", async () => {
    expect(await saveProfile(form({ ...EMPTY_PROFILE, nationalId: "0012345678" }), "account-a")).toMatchObject({
      status: "invalid", errors: { nationalId: expect.any(String) }
    });
    expect(mocks.persistProfile).not.toHaveBeenCalled();
  });

  it.each([{ ...EMPTY_PROFILE }, { ...EMPTY_PROFILE, gender: "male" }, profile])("saves validated partial and complete data only for the current session owner", async (value) => {
    expect(await saveProfile(form(value), "account-a")).toEqual({ status: "saved", profile: value });
    expect(mocks.persistProfile).toHaveBeenCalledExactlyOnceWith("account-a", value);
  });

  it("passes canonical digits and date to persistence", async () => {
    expect(await saveProfile(form({ ...profile, postalCode: "۰۱۲۳۴۵۶۷۸۹", birthDate: "۱۳۷۵/۶/۱۵" }), "account-a")).toEqual({ status: "saved", profile });
    expect(mocks.persistProfile).toHaveBeenCalledExactlyOnceWith("account-a", profile);
  });

  it.each(["auth", "write"])("fails safely after a %s error", async (kind) => {
    (kind === "auth" ? mocks.getCurrentUser : mocks.persistProfile).mockRejectedValue(new Error("private storage detail"));
    const result = await saveProfile(form(), "account-a");
    expect(result).toMatchObject({ status: "error", message: expect.any(String) });
    expect(JSON.stringify(result)).not.toContain("private storage detail");
    if (kind === "auth") expect(mocks.persistProfile).not.toHaveBeenCalled();
  });
});

describe("purchase eligibility", () => {
  it("checks the active session for sign-in-only steps without reading the full profile", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "account-a" });
    expect(await checkPurchaseEligibility(true)).toEqual({ status: "unauthenticated" });
    expect(await checkPurchaseEligibility(true)).toEqual({ status: "ready" });
    expect(mocks.getProfile).not.toHaveBeenCalled();
  });

  it("requires an authenticated session", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    expect(await checkPurchaseEligibility()).toEqual({ status: "unauthenticated" });
    expect(mocks.getProfile).not.toHaveBeenCalled();
  });

  it("reports every missing required field in an empty stored profile", async () => {
    expect(await checkPurchaseEligibility()).toEqual({ status: "incomplete", missing: PROFILE_FIELDS.map(({ key }) => key) });
    expect(mocks.getProfile).toHaveBeenCalledExactlyOnceWith("account-a");
  });

  it("treats invalid persisted fields as incomplete, not merely nonempty", async () => {
    mocks.getProfile.mockResolvedValue({ ...profile, postalCode: "123" });
    expect(await checkPurchaseEligibility()).toEqual({ status: "incomplete", missing: ["postalCode"] });
  });

  it("rereads identity and saved fields for every attempt", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "account-a" }).mockResolvedValueOnce({ id: "account-b" });
    mocks.getProfile.mockResolvedValueOnce(profile).mockResolvedValueOnce({ ...profile, address: "" });
    expect(await checkPurchaseEligibility()).toEqual({ status: "ready" });
    expect(await checkPurchaseEligibility()).toEqual({ status: "incomplete", missing: ["address"] });
    expect(mocks.getCurrentUser).toHaveBeenCalledTimes(2);
    expect(mocks.getProfile.mock.calls).toEqual([["account-a"], ["account-b"]]);
  });

  it.each(["auth", "read"])("fails closed on a %s error", async (kind) => {
    (kind === "auth" ? mocks.getCurrentUser : mocks.getProfile).mockRejectedValue(new Error("private storage detail"));
    const result = await checkPurchaseEligibility();
    expect(result).toMatchObject({ status: "error", message: expect.any(String) });
    expect(JSON.stringify(result)).not.toContain("private storage detail");
  });
});
