export type CalendarKind = "persian" | "gregorian";
export type CalendarDate = { year: number; month: number; day: number };
export const DAY_MS = 86_400_000;
export const PERSIAN_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
export const GREGORIAN_MONTHS = ["ژانویه", "فوریه", "مارس", "آوریل", "مه", "ژوئن", "ژوئیه", "اوت", "سپتامبر", "اکتبر", "نوامبر", "دسامبر"];
const persian = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" });
const tehran = new Intl.DateTimeFormat("en-US-u-ca-gregory-nu-latn", { timeZone: "Asia/Tehran", year: "numeric", month: "numeric", day: "numeric" });

function parts(formatter: Intl.DateTimeFormat, date: Date): CalendarDate {
  const values = formatter.formatToParts(date);
  const get = (name: string) => Number(values.find((part) => part.type === name)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}
export function calendarDate(date: Date, kind: CalendarKind): CalendarDate {
  return kind === "persian" ? parts(persian, date) : { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}
export function calendarToDate(value: CalendarDate, kind: CalendarKind): Date | null {
  const { year, month, day } = value;
  if (![year, month, day].every(Number.isInteger) || year < (kind === "persian" ? 1200 : 1821) || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (kind === "gregorian") {
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
  }
  const ordinal = (item: CalendarDate) => item.year * 10000 + item.month * 100 + item.day;
  const target = ordinal(value);
  let first = Math.floor(Date.UTC(year + 621, 0, 1) / DAY_MS);
  let last = Math.floor(Date.UTC(year + 622, 11, 31) / DAY_MS);
  while (first <= last) {
    const middle = Math.floor((first + last) / 2);
    const date = new Date(middle * DAY_MS);
    const actual = ordinal(calendarDate(date, "persian"));
    if (actual === target) return date;
    if (actual < target) first = middle + 1; else last = middle - 1;
  }
  return null;
}
export function dateString(value: CalendarDate): string {
  return `${value.year}/${String(value.month).padStart(2, "0")}/${String(value.day).padStart(2, "0")}`;
}
export function storedBirthDate(value: string): Date | null {
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(value);
  return match ? calendarToDate({ year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }, "persian") : null;
}
export function todayInTehran(now = new Date()): string {
  return dateString(parts(tehran, now));
}
export function monthDates(year: number, month: number, kind: CalendarKind): Date[] {
  const first = calendarToDate({ year, month, day: 1 }, kind);
  if (!first) return [];
  // Fixed six-week grid; adjacent days remain visible for context.
  const offset = kind === "persian" ? (first.getUTCDay() + 1) % 7 : first.getUTCDay();
  return Array.from({ length: 42 }, (_, index) => new Date(first.getTime() + (index - offset) * DAY_MS));
}
export function storedISODate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? calendarToDate({ year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }, "gregorian") : null;
}
export const MIN_BIRTH_DATE = calendarToDate({ year: 1200, month: 1, day: 1 }, "persian")!;
