import { describe, expect, it } from "vitest";
import { parsePassengers, passengerQuery, passengerSeats, passengerTotal, passengerTypeAt, validPassengers } from "../../lib/flight-passengers";

describe("flight passenger composition", () => {
  it("requires an adult and one adult per lap infant, with nine seated travelers maximum", () => {
    expect(validPassengers({ adults: 0, children: 1, infants: 0 })).toBe(false);
    expect(validPassengers({ adults: 1, children: 0, infants: 2 })).toBe(false);
    expect(validPassengers({ adults: 1, children: 8, infants: 1 })).toBe(true);
    expect(validPassengers({ adults: 1, children: 9, infants: 0 })).toBe(false);
    expect(validPassengers({ adults: 2, children: -1, infants: 0 })).toBe(false);
    expect(validPassengers({ adults: 1.5, children: 0, infants: 0 })).toBe(false);
  });
  it("counts infants as travelers but not seats and respects actual capacity", () => {
    const group = { adults: 2, children: 0, infants: 2 };
    expect(passengerTotal(group)).toBe(4);
    expect(passengerSeats(group)).toBe(2);
    expect(validPassengers(group, 2)).toBe(true);
    expect(validPassengers({ ...group, children: 1 }, 2)).toBe(false);
  });
  it("round-trips the largest party and preserves legacy home links", () => {
    const group = { adults: 9, children: 0, infants: 9 };
    expect(parsePassengers(Object.fromEntries(new URLSearchParams(passengerQuery(group))))).toEqual(group);
    expect(parsePassengers({ travelers: "3" })).toEqual({ adults: 3, children: 0, infants: 0 });
    expect(parsePassengers({})).toEqual({ adults: 1, children: 0, infants: 0 });
  });
  it.each([
    { travelers: "18" }, { travelers: "1junk" }, { adults: "1" },
    { adults: ["1", "2"], children: "0", infants: "0" },
    { travelers: "3", adults: "1", children: "0", infants: "1" },
    { adults: "0", children: "1", infants: "0" },
    { adults: "1", children: "0", infants: "2" },
  ])("rejects invalid or inconsistent query values %j", query => expect(parsePassengers(query)).toBeNull());
  it("uses exact second and twelfth birthdays on the outbound date", () => {
    expect(passengerTypeAt("2028-01-11", "2030-01-10")).toBe("infant");
    expect(passengerTypeAt("2028-01-10", "2030-01-10")).toBe("child");
    expect(passengerTypeAt("2018-01-11", "2030-01-10")).toBe("child");
    expect(passengerTypeAt("2018-01-10", "2030-01-10")).toBe("adult");
    expect(passengerTypeAt("2028-02-29", "2030-02-28")).toBe("infant");
    expect(passengerTypeAt("2028-02-29", "2030-03-01")).toBe("child");
    expect(passengerTypeAt("2027-02-29", "2030-01-10")).toBeNull();
    expect(passengerTypeAt("2031-01-01", "2030-01-10")).toBeNull();
  });
});
