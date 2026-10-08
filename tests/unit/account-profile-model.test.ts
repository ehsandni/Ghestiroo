import { describe, expect, it } from "vitest";
import {
  EMPTY_PROFILE,
  PROFILE_FIELDS,
  getProfileCompletion,
  getProfileFieldErrors,
  normalizeDigits,
  validateProfile,
  type Profile
} from "@/app/account/profile-model";

const now = new Date("2026-10-03T09:00:00.000Z");
const completeProfile: Profile = {
  address: "تهران، خیابان نمونه، پلاک ۱۲",
  postalCode: "0123456789",
  birthDate: "1375/06/15",
  gender: "female",
  // Synthetic checksum fixture, not a real person's identity.
  nationalId: "0012345679"
};

describe("account profile validation", () => {
  // Synthetic fixtures cover both checksum branches, especially remainder 2.
  it.each(["0012345040", "0012345131", "0012345059", "7731689956"])("accepts checksum-valid code %s", (nationalId) => {
    expect(getProfileFieldErrors({ ...completeProfile, nationalId }, { now }).nationalId).toBeUndefined();
  });

  it.each(["0012345041", "0012345130", "0012345052", "7731689951", ...Array.from({ length: 10 }, (_, digit) => String(digit).repeat(10))])("rejects checksum-invalid or repeated code %s", (nationalId) => {
    expect(getProfileFieldErrors({ ...completeProfile, nationalId }, { now }).nationalId).toBe("کد ملی واردشده معتبر نیست. لطفاً آن را مطابق کارت ملی اصلاح کنید.");
  });

  it.each(["12345679", "012345679", "00123 5679", "00123-5679", "001234567x"])("does not guess missing digits or remove non-digits: %s", (nationalId) => {
    expect(getProfileFieldErrors({ ...completeProfile, nationalId }, { now }).nationalId).toContain("دقیقاً ۱۰ رقم");
  });

  it("normalizes Persian and Arabic numerals without losing leading zeros", () => {
    expect(normalizeDigits("۰۰١۲٣۴٥۶٧۸٩")).toBe("00123456789");
    expect(validateProfile({ ...completeProfile, nationalId: "۰۰۱۲۳۴۵۶۷۹", postalCode: "٠١٢٣٤٥٦٧٨٩", birthDate: "۱۳۷۵/۶/۱۵" }, { now })).toEqual({
      success: true,
      profile: { ...completeProfile, address: "تهران، خیابان نمونه، پلاک 12" }
    });
  });

  it("allows an empty draft to be saved but never authorizes it for purchase", () => {
    expect(validateProfile(EMPTY_PROFILE, { allowPartial: true, now }).success).toBe(true);
    expect(validateProfile(EMPTY_PROFILE, { now }).success).toBe(false);
    expect(getProfileCompletion(EMPTY_PROFILE)).toEqual({
      completed: 0, total: 5, missing: PROFILE_FIELDS.map(({ key }) => key), isComplete: false
    });
  });

  it("counts only valid populated fields in a partial profile", () => {
    const profile = { ...EMPTY_PROFILE, gender: "male", postalCode: "0123456789" };
    expect(validateProfile(profile, { allowPartial: true, now }).success).toBe(true);
    expect(getProfileCompletion(profile)).toEqual({
      completed: 2, total: 5, missing: ["nationalId", "birthDate", "address"], isComplete: false
    });
  });

  it("rejects malformed populated fields even for a partial save", () => {
    const result = validateProfile({ ...EMPTY_PROFILE, postalCode: "123", nationalId: "1234567890" }, { allowPartial: true, now });
    expect(result.success).toBe(false);
    if (!result.success) expect(Object.keys(result.errors).sort()).toEqual(["nationalId", "postalCode"]);
  });

  it.each(["0000000000", "1111111111", "9999999999", "0012345678", "012345679", "00123456790", "001234567x"])("rejects invalid national ID %s", (nationalId) => {
    expect(getProfileFieldErrors({ ...completeProfile, nationalId }, { now }).nationalId).toBeTruthy();
  });

  it.each(["123456789", "12345678901", "12345 6789", "12345-6789", "012345678x"])("rejects invalid postcode %s", (postalCode) => {
    expect(getProfileFieldErrors({ ...completeProfile, postalCode }, { now }).postalCode).toBeTruthy();
  });

  it("trims postcode whitespace while preserving a leading zero", () => {
    const result = validateProfile({ ...completeProfile, postalCode: " 0123456789 " }, { now });
    expect(result.success).toBe(true);
    if (result.success) expect(result.profile.postalCode).toBe("0123456789");
  });

  it.each(["1399/12/30", "1403/12/30", "1375-6-15", "1405/07/11"])("accepts valid Jalali date %s", (birthDate) => {
    expect(getProfileFieldErrors({ ...completeProfile, birthDate }, { now }).birthDate).toBeUndefined();
  });

  it.each(["1400/12/30", "1404/12/30", "1400/07/31", "1400/13/01", "1400/00/12", "1400/01/00", "1400/01/32", "1199/01/01", "2026/10/03", "not-a-date"])("rejects invalid Jalali date %s", (birthDate) => {
    expect(getProfileFieldErrors({ ...completeProfile, birthDate }, { now }).birthDate).toBeTruthy();
  });

  it("uses today's Tehran date and rejects future or invalid dates", () => {
    const nearTehranMidnight = new Date("2026-10-02T21:00:00.000Z");
    expect(getProfileFieldErrors({ ...completeProfile, birthDate: "1405/07/11" }, { now: nearTehranMidnight }).birthDate).toBeUndefined();
    expect(getProfileFieldErrors({ ...completeProfile, birthDate: "1405/07/12" }, { now }).birthDate).toBeTruthy();
    expect(getProfileFieldErrors(completeProfile, { now: new Date(NaN) }).birthDate).toBeTruthy();
  });

  it.each([null, undefined, [], "profile", {}, { ...completeProfile, userId: "another-user" }, { ...completeProfile, postalCode: 1234567890 }, { ...completeProfile, address: "x".repeat(521) }])("rejects malformed schemas", (input) => {
    expect(validateProfile(input, { allowPartial: true, now }).success).toBe(false);
  });

  it("checks address limits, control characters and enumerated gender", () => {
    for (const address of ["تهران", "آدرس نمونه\u0000 نامعتبر", "x".repeat(501)]) {
      expect(getProfileFieldErrors({ ...completeProfile, address }, { now }).address).toBeTruthy();
    }
    expect(getProfileFieldErrors({ ...completeProfile, gender: "unknown" }, { now }).gender).toBeTruthy();
    expect(getProfileFieldErrors({ ...completeProfile, gender: "other" }, { now }).gender).toBeTruthy();
    for (const gender of ["male", "female"]) {
      expect(getProfileFieldErrors({ ...completeProfile, gender }, { now }).gender).toBeUndefined();
    }
  });

  it("revokes completeness when a required field becomes empty or invalid", () => {
    expect(getProfileCompletion(completeProfile)).toMatchObject({ isComplete: true, completed: 5 });
    expect(getProfileCompletion({ ...completeProfile, nationalId: "0012345678" })).toMatchObject({ isComplete: false, missing: ["nationalId"] });
    expect(getProfileCompletion({ ...completeProfile, address: "   " }).isComplete).toBe(false);
  });
});
