/** Optional room preferences. Only the hotel's own rates determine bookable rooms. */
export type TourRoom = { adults: number; infants: number; ages: number[] };

export function tourGuests(rooms: readonly TourRoom[]) {
  const adults = rooms.reduce((sum, room) => sum + room.adults, 0);
  const infants = rooms.reduce((sum, room) => sum + room.infants, 0);
  const ages = rooms.flatMap(room => room.ages);
  return { adults, infants, ages, total: adults + infants + ages.length };
}

// The tour filters use URLs of bounded length. Each tuple is adults, infants, then child ages.
export const encodeTourRooms = (rooms: readonly TourRoom[]) =>
  JSON.stringify(rooms.map(room => [room.adults, room.infants, ...room.ages]));

// Keep the room preference in share and return links only, outside the server's quote payload.
export function roomPreferenceQuery(rooms: TourRoom[] | null, travelers: number) {
  if (!rooms || tourGuests(rooms).total !== travelers) return "";
  return "&tour_rooms=" + encodeURIComponent(encodeTourRooms(rooms));
}

export function readTourRooms(value: unknown, travelers: number): TourRoom[] | null {
  if (typeof value !== "string" || !value || value.length > 160 || !Number.isInteger(travelers) || travelers < 1 || travelers > 9) return null;
  try {
    const raw: unknown = JSON.parse(value);
    if (!Array.isArray(raw) || !raw.length || raw.length > 9) return null;
    const rooms: TourRoom[] = [];
    for (const tuple of raw) {
      if (!Array.isArray(tuple) || tuple.length < 2 || !tuple.every(Number.isInteger)) return null;
      const [adults, infants, ...ages] = tuple;
      if (adults < 1 || adults > 9 || infants < 0 || infants > 8 || ages.some(age => age < 2 || age > 11)) return null;
      rooms.push({ adults, infants, ages });
    }
    return tourGuests(rooms).total === travelers ? rooms : null;
  } catch {
    return null;
  }
}

export function roomDescription(room: TourRoom): string {
  const count = (n: number) => n.toLocaleString("fa-IR");
  return [`${count(room.adults)} بزرگسال`,
    room.ages.length && `${count(room.ages.length)} کودک (${room.ages.map(count).join("، ")} سال)`,
    room.infants && `${count(room.infants)} نوزاد`
  ].filter(Boolean).join("، ");
}
