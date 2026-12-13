import { describe, expect, it } from "vitest";
import {
  encodeTourRooms, readTourRooms, roomDescription, roomPreferenceQuery, tourGuests, type TourRoom
} from "@/lib/tour-search-rooms";

describe("tour room preferences", () => {
  const rooms: TourRoom[] = [
    { adults: 1, infants: 1, ages: [8] },
    { adults: 2, infants: 0, ages: [2, 11] }
  ];

  it("preserves the assigned room, ages and party size through a shared URL", () => {
    const link = new URL("/tours?travelers=7" + roomPreferenceQuery(rooms, 7), "https://example.test");
    const saved = readTourRooms(link.searchParams.get("tour_rooms"), Number(link.searchParams.get("travelers")));
    expect(saved).toEqual(rooms);
    expect(tourGuests(saved!)).toEqual({ adults: 3, infants: 1, ages: [8, 2, 11], total: 7 });
    expect(roomDescription(rooms[0])).toBe("۱ بزرگسال، ۱ کودک (۸ سال)، ۱ نوزاد");
  });

  it("drops stale room data when a hotel selection changes the party size", () => {
    expect(roomPreferenceQuery(rooms, 6)).toBe("");
    expect(readTourRooms(encodeTourRooms(rooms), 6)).toBeNull();
    expect(roomPreferenceQuery(null, 1)).toBe("");
  });

  it("preserves a solo traveler and supports nine separate rooms", () => {
    const solo = { adults: 1, infants: 0, ages: [] };
    const nine = Array.from({ length: 9 }, () => solo);
    expect(readTourRooms("[[1,0]]", 1)).toEqual([solo]);
    expect(readTourRooms(encodeTourRooms(nine), 9)).toEqual(nine);
    expect(readTourRooms(encodeTourRooms([...nine, solo]), 10)).toBeNull();
  });

  it.each([
    "", "null", "[]", "malformed", "[[3]]", "[[0,0,4,5,6]]", "[[2,0,1]]", "[[2,0,12]]",
    "[[1.5,1.5]]", "[[3,-1,8]]", "[[1,0,8,2.1]]", "[[1,0,8,2]]" + " ".repeat(160)
  ])("rejects malformed or out-of-range preferences %s", value => {
    expect(readTourRooms(value, 3)).toBeNull();
  });
});
