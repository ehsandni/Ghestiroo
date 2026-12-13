export type HotelRoomGuests = { adults: number; childAges: number[] };

export function readHotelRoomGuests(value: unknown, rooms: number, guests: number): HotelRoomGuests[] | undefined {
  try {
    const rows: unknown = typeof value === "string" ? JSON.parse(value) : value;
    if (!Array.isArray(rows) || rows.length !== rooms || rows.length > 5) return;
    if (!rows.every(row => row && Number.isInteger(row.adults) && row.adults >= 1 && row.adults <= 20
      && Array.isArray(row.childAges) && row.childAges.every((age: unknown) => typeof age === "number" && Number.isInteger(age) && age >= 0 && age <= 11))) return;
    if (rows.reduce((sum, row) => sum + row.adults + row.childAges.length, 0) !== guests) return;
    return rows;
  } catch { return; }
}
