export type Profile = {
  address: string;
  postalCode: string;
  birthDate: string;
  gender: string;
  nationalId: string;
};

export type ProfileField = keyof Profile;
export type ProfileErrors = Partial<Record<ProfileField, string>>;

export const EMPTY_PROFILE: Profile = {
  address: "",
  postalCode: "",
  birthDate: "",
  gender: "",
  nationalId: ""
};

export const PROFILE_FIELDS: ReadonlyArray<{ key: ProfileField; label: string }> = [
  { key: "nationalId", label: "کد ملی" },
  { key: "birthDate", label: "تاریخ تولد" },
  { key: "gender", label: "جنسیت" },
  { key: "address", label: "آدرس" },
  { key: "postalCode", label: "کد پستی" }
];

export type ProfileValidationOptions = {
  /** Empty fields may be saved, but a populated field must always be valid. */
  allowPartial?: boolean;
  /** A clock override for deterministic validation tests. */
  now?: Date;
};

export type ProfileValidationResult =
  | { success: true; profile: Profile }
  | { success: false; errors: ProfileErrors };

export type SaveProfileResult =
  | { status: "saved"; profile: Profile }
  | { status: "invalid"; errors: ProfileErrors }
  | { status: "unauthenticated" | "error"; message: string };

export type PurchaseEligibilityResult =
  | { status: "ready" }
  | { status: "incomplete"; missing: ProfileField[] }
  | { status: "unauthenticated" }
  | { status: "error"; message: string };

const fieldLimits: Record<ProfileField, number> = {
  address: 500,
  postalCode: 10,
  birthDate: 10,
  gender: 20,
  nationalId: 10
};

const utcPersianCalendar = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric"
});
const tehranPersianCalendar = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  timeZone: "Asia/Tehran", year: "numeric", month: "numeric", day: "numeric"
});

export function normalizeDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function calendarParts(formatter: Intl.DateTimeFormat, date: Date): [number, number, number] {
  const parts = formatter.formatToParts(date);
  return ["year", "month", "day"].map((part) => Number(parts.find((item) => item.type === part)?.value)) as [number, number, number];
}

function dateOrdinal([year, month, day]: [number, number, number]): number {
  return year * 10000 + month * 100 + day;
}

function canonicalBirthDate(value: string, now: Date): string | null {
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(value);
  if (!match || !Number.isFinite(now.getTime())) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const today = calendarParts(tehranPersianCalendar, now);
  if (year < 1200 || year > today[0] || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const target = dateOrdinal([year, month, day]);
  if (target > dateOrdinal(today)) return null;

  // Intl is the calendar authority: a bounded day search verifies leap days
  // and month lengths without imposing an approximate leap-year formula.
  const millisecondsPerDay = 86_400_000;
  let first = Math.floor(Date.UTC(year + 621, 0, 1) / millisecondsPerDay);
  let last = Math.floor(Date.UTC(year + 622, 11, 31) / millisecondsPerDay);
  while (first <= last) {
    const middle = Math.floor((first + last) / 2);
    const actual = dateOrdinal(calendarParts(utcPersianCalendar, new Date(middle * millisecondsPerDay)));
    if (actual === target) return `${year}/${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}`;
    if (actual < target) first = middle + 1;
    else last = middle - 1;
  }
  return null;
}

function validNationalId(value: string): boolean {
  if (!/^\d{10}$/.test(value) || /^(\d)\1{9}$/.test(value)) return false;
  const remainder = [...value.slice(0, 9)].reduce((sum, digit, index) => sum + Number(digit) * (10 - index), 0) % 11;
  return Number(value[9]) === (remainder < 2 ? remainder : 11 - remainder);
}

export function validateProfile(input: unknown, options: ProfileValidationOptions = {}): ProfileValidationResult {
  const profile = { ...EMPTY_PROFILE };
  const errors: ProfileErrors = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { success: false, errors: { address: "اطلاعات ارسالی معتبر نیست؛ دوباره تلاش کنید." } };
  }
  const values = input as Record<string, unknown>;
  if (Object.keys(values).some((key) => !PROFILE_FIELDS.some((field) => field.key === key))) {
    return { success: false, errors: { address: "اطلاعات ارسالی معتبر نیست؛ دوباره تلاش کنید." } };
  }

  for (const { key, label } of PROFILE_FIELDS) {
    const raw = values[key];
    if (!Object.hasOwn(values, key) || typeof raw !== "string") {
      errors[key] = `${label} را به‌درستی وارد کنید.`;
      continue;
    }
    // Bound untrusted values before trimming, replacing, or calendar parsing.
    if (raw.length > fieldLimits[key] + 20) {
      errors[key] = `${label} بیش از اندازه طولانی است.`;
      continue;
    }
    const value = normalizeDigits(raw.trim());
    profile[key] = value;
    if (!value) {
      if (!options.allowPartial) errors[key] = `${label} را وارد کنید.`;
      continue;
    }
    if (value.length > fieldLimits[key]) {
      errors[key] = `${label} بیش از اندازه طولانی است.`;
      continue;
    }
    switch (key) {
      case "address":
        if (value.length < 10 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
          errors.address = "آدرس کامل شامل شهر، خیابان و پلاک را وارد کنید (۱۰ تا ۵۰۰ نویسه).";
        }
        break;
      case "postalCode":
        if (!/^\d{10}$/.test(value)) errors.postalCode = "کد پستی باید دقیقاً ۱۰ رقم باشد.";
        break;
      case "nationalId":
        if (!validNationalId(value)) errors.nationalId = "کد ملی ۱۰ رقمی معتبر وارد کنید.";
        break;
      case "gender":
        if (!["female", "male", "other"].includes(value)) errors.gender = "جنسیت را از گزینه‌های موجود انتخاب کنید.";
        break;
      case "birthDate": {
        const birthDate = canonicalBirthDate(value, options.now ?? new Date());
        if (!birthDate) errors.birthDate = "تاریخ شمسی معتبر و پیش از امروز یا امروز وارد کنید؛ مانند ۱۳۷۵/۰۶/۱۵.";
        else profile.birthDate = birthDate;
        break;
      }
    }
  }
  return Object.keys(errors).length ? { success: false, errors } : { success: true, profile };
}

export function getProfileFieldErrors(input: unknown, options: ProfileValidationOptions = {}): ProfileErrors {
  const result = validateProfile(input, options);
  return result.success ? {} : result.errors;
}

export function getProfileCompletion(profile: Profile): { completed: number; total: number; missing: ProfileField[]; isComplete: boolean } {
  const errors = getProfileFieldErrors(profile);
  const missing = PROFILE_FIELDS.filter(({ key }) => Boolean(errors[key])).map(({ key }) => key);
  return { completed: PROFILE_FIELDS.length - missing.length, total: PROFILE_FIELDS.length, missing, isComplete: missing.length === 0 };
}
