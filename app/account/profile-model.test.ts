import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_PROFILE,
  PROFILE_FIELDS,
  getProfileCompletion,
  getProfileFieldErrors,
  normalizeDigits,
  validateProfile,
  type Profile
} from "./profile-model";

const now = new Date("2026-10-03T09:00:00.000Z");
const completeProfile: Profile = {
  address: "تهران، خیابان نمونه، پلاک ۱۲",
  postalCode: "0123456789",
  birthDate: "1375/06/15",
  gender: "female",
  // Synthetic checksum fixture, not a real person's identity.
  nationalId: "0012345679"
};

test("normalizes Persian and Arabic numerals while preserving leading zeros", () => {
  assert.equal(normalizeDigits("۰۰١۲٣۴٥۶٧۸٩"), "00123456789");
  const result = validateProfile({ ...completeProfile, nationalId: "۰۰۱۲۳۴۵۶۷۹", postalCode: "٠١٢٣٤٥٦٧٨٩", birthDate: "۱۳۷۵/۶/۱۵" }, { now });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.profile.nationalId, "0012345679");
  assert.equal(result.profile.postalCode, "0123456789");
  assert.equal(result.profile.birthDate, "1375/06/15");
});

test("an empty profile can be saved partially but is never purchase-ready", () => {
  assert.equal(validateProfile(EMPTY_PROFILE, { allowPartial: true, now }).success, true);
  assert.equal(validateProfile(EMPTY_PROFILE, { now }).success, false);
  assert.deepEqual(getProfileCompletion(EMPTY_PROFILE), {
    completed: 0,
    total: 5,
    missing: PROFILE_FIELDS.map(({ key }) => key),
    isComplete: false
  });
});

test("valid partial saves only count validated populated fields", () => {
  const profile = { ...EMPTY_PROFILE, gender: "male", postalCode: "0123456789" };
  assert.equal(validateProfile(profile, { allowPartial: true, now }).success, true);
  assert.deepEqual(getProfileCompletion(profile), {
    completed: 2,
    total: 5,
    missing: ["nationalId", "birthDate", "address"],
    isComplete: false
  });
});

test("partial saves reject malformed populated values", () => {
  const result = validateProfile({ ...EMPTY_PROFILE, postalCode: "123", nationalId: "1234567890" }, { allowPartial: true, now });
  assert.equal(result.success, false);
  if (result.success) return;
  assert.deepEqual(Object.keys(result.errors).sort(), ["nationalId", "postalCode"]);
});

test("national ID requires a correct checksum and disallows repeated digits", () => {
  for (const nationalId of ["0000000000", "1111111111", "9999999999", "0012345678", "012345679", "00123456790", "001234567x"]) {
    assert.ok(getProfileFieldErrors({ ...completeProfile, nationalId }, { now }).nationalId, nationalId);
  }
  assert.equal(getProfileFieldErrors(completeProfile, { now }).nationalId, undefined);
});

test("postcode must contain ten digits and retains leading zeros", () => {
  for (const postalCode of ["123456789", "12345678901", "12345 6789", "12345-6789", "012345678x"]) {
    assert.ok(getProfileFieldErrors({ ...completeProfile, postalCode }, { now }).postalCode, postalCode);
  }
  const result = validateProfile({ ...completeProfile, postalCode: " 0123456789 " }, { now });
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.profile.postalCode, "0123456789");
});

test("Jalali date validity follows Intl calendar, including Esfand leap days", () => {
  for (const birthDate of ["1399/12/30", "1403/12/30", "1375-6-15", "1405/07/11"]) {
    assert.equal(getProfileFieldErrors({ ...completeProfile, birthDate }, { now }).birthDate, undefined, birthDate);
  }
  for (const birthDate of ["1400/12/30", "1404/12/30", "1400/07/31", "1400/13/01", "1400/00/12", "1400/01/00", "1400/01/32", "1199/01/01", "2026/10/03", "not-a-date"]) {
    assert.ok(getProfileFieldErrors({ ...completeProfile, birthDate }, { now }).birthDate, birthDate);
  }
});

test("today is accepted in Tehran and a future birthday is rejected", () => {
  assert.equal(getProfileFieldErrors({ ...completeProfile, birthDate: "1405/07/11" }, { now }).birthDate, undefined);
  assert.ok(getProfileFieldErrors({ ...completeProfile, birthDate: "1405/07/12" }, { now }).birthDate);
  const nearTehranMidnight = new Date("2026-10-02T21:00:00.000Z");
  assert.equal(getProfileFieldErrors({ ...completeProfile, birthDate: "1405/07/11" }, { now: nearTehranMidnight }).birthDate, undefined);
});

test("rejects malformed schema, unexpected fields, non-strings, and oversized fields", () => {
  for (const input of [null, undefined, [], "profile", {}, { ...completeProfile, userId: "another-user" }, { ...completeProfile, postalCode: 1234567890 }, { ...completeProfile, address: "x".repeat(521) }]) {
    assert.equal(validateProfile(input, { allowPartial: true, now }).success, false);
  }
});

test("checks address and gender with field-specific feedback", () => {
  assert.ok(getProfileFieldErrors({ ...completeProfile, address: "تهران" }, { now }).address);
  assert.ok(getProfileFieldErrors({ ...completeProfile, address: "آدرس نمونه\u0000 نامعتبر" }, { now }).address);
  assert.ok(getProfileFieldErrors({ ...completeProfile, gender: "unknown" }, { now }).gender);
  assert.ok(getProfileFieldErrors({ ...completeProfile, gender: "other" }, { now }).gender);
  for (const gender of ["male", "female"]) {
    assert.equal(getProfileFieldErrors({ ...completeProfile, gender }, { now }).gender, undefined);
  }
});

test("complete validated profile is ready and editing a required field revokes completeness", () => {
  assert.equal(getProfileCompletion(completeProfile).isComplete, true);
  assert.equal(getProfileCompletion(completeProfile).completed, 5);
  const changed = getProfileCompletion({ ...completeProfile, nationalId: "0012345678" });
  assert.equal(changed.isComplete, false);
  assert.deepEqual(changed.missing, ["nationalId"]);
  assert.equal(getProfileCompletion({ ...completeProfile, address: "   " }).isComplete, false);
});
