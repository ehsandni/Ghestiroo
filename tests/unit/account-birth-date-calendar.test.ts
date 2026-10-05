import { describe, expect, it } from "vitest";
import { calendarDate, calendarToDate, dateString, DAY_MS, MIN_BIRTH_DATE, monthDates, storedBirthDate, todayInTehran } from "@/app/account/birth-date-calendar";
import { EMPTY_PROFILE, getProfileFieldErrors } from "@/app/account/profile-model";

describe("account popup calendar", () => {
  it.each(["1200/01/01", "1375/06/15", "1399/12/30", "1403/12/30", "1405/07/13"])("round-trips the canonical Persian birth date %s", (value) => {
    const date = storedBirthDate(value);
    expect(date).not.toBeNull();
    expect(dateString(calendarDate(date!, "persian"))).toBe(value);
    expect(calendarToDate(calendarDate(date!, "gregorian"), "gregorian")).toEqual(date);
    expect(getProfileFieldErrors({ ...EMPTY_PROFILE, birthDate: value }, { allowPartial: true, now: new Date("2026-10-05T12:00:00Z") }).birthDate).toBeUndefined();
  });

  it.each(["", "not-a-date", "1199/01/01", "1400/12/30", "1404/12/30", "1400/07/31", "1400/13/01", "1400/00/01", "1400/01/00", "1400/01/32"])("rejects invalid or unsupported stored date %s", (value) => {
    expect(storedBirthDate(value)).toBeNull();
  });

  it("accepts Gregorian leap days and rejects overflow or fractional inputs", () => {
    expect(calendarToDate({ year: 2024, month: 2, day: 29 }, "gregorian")?.toISOString()).toBe("2024-02-29T00:00:00.000Z");
    for (const value of [{ year: 2023, month: 2, day: 29 }, { year: 2024, month: 4, day: 31 }, { year: 2024, month: 13, day: 1 }, { year: 2024, month: 1, day: 0 }, { year: 2024.5, month: 1, day: 1 }, { year: NaN, month: 1, day: 1 }]) {
      expect(calendarToDate(value, "gregorian")).toBeNull();
    }
  });

  it("converts Gregorian choices to the identical Persian day rather than reinterpreting year/month", () => {
    const choice = calendarToDate({ year: 1996, month: 9, day: 5 }, "gregorian")!;
    expect(calendarDate(choice, "persian")).toEqual({ year: 1375, month: 6, day: 15 });
    expect(dateString(calendarDate(choice, "persian"))).toBe("1375/06/15");
  });

  it("builds six full Persian weeks starting on Saturday with adjacent month context", () => {
    const dates = monthDates(1403, 12, "persian");
    expect(dates).toHaveLength(42);
    expect(dates[0].getUTCDay()).toBe(6);
    expect(dates.filter((date) => calendarDate(date, "persian").month === 12)).toHaveLength(30);
    dates.slice(1).forEach((date, index) => expect(date.getTime() - dates[index].getTime()).toBe(DAY_MS));
  });

  it("builds Gregorian weeks starting on Sunday and handles the year boundary", () => {
    const dates = monthDates(2026, 1, "gregorian");
    expect(dates).toHaveLength(42);
    expect(dates[0].getUTCDay()).toBe(0);
    expect(calendarDate(dates[0], "gregorian").year).toBe(2025);
    expect(dates.filter((date) => calendarDate(date, "gregorian").month === 1)).toHaveLength(31);
    expect(monthDates(2026, 13, "gregorian")).toEqual([]);
  });

  it("uses Tehran's day at the UTC midnight boundary for future-date limits", () => {
    expect(todayInTehran(new Date("2026-10-04T20:29:59Z"))).toBe("2026/10/04");
    expect(todayInTehran(new Date("2026-10-04T20:30:00Z"))).toBe("2026/10/05");
    expect(calendarDate(MIN_BIRTH_DATE, "persian")).toEqual({ year: 1200, month: 1, day: 1 });
  });
});
