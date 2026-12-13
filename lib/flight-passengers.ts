export type FlightPassengers = { adults: number; children: number; infants: number };
export type PassengerType = "adult" | "child" | "infant";
export const passengerLabels: Record<PassengerType, string> = { adult: "بزرگسال", child: "کودک", infant: "نوزاد" };
export const defaultPassengers = (): FlightPassengers => ({ adults: 1, children: 0, infants: 0 });
export const passengerSeats = (value: FlightPassengers) => value.adults + value.children;
export const passengerTotal = (value: FlightPassengers) => passengerSeats(value) + value.infants;

export function validPassengers(value: FlightPassengers, maxSeats = 9): boolean {
  return [value.adults, value.children, value.infants].every(n => Number.isInteger(n) && n >= 0)
    && value.adults >= 1 && value.infants <= value.adults && passengerSeats(value) <= Math.min(9, maxSeats);
}

// Legacy links from the home search contain only a total; these represent adults.
export function parsePassengers(query: Record<string, string | string[] | undefined>): FlightPassengers | null {
  const keys = ["adults", "children", "infants"] as const;
  if (keys.every(key => query[key] === undefined)) {
    const count = query.travelers ?? "1";
    return typeof count === "string" && /^[1-9]$/.test(count) ? { adults: Number(count), children: 0, infants: 0 } : null;
  }
  if (!keys.every(key => typeof query[key] === "string" && /^[0-9]$/.test(query[key] as string))) return null;
  const value = { adults: Number(query.adults), children: Number(query.children), infants: Number(query.infants) };
  if (!validPassengers(value)) return null;
  if (query.travelers !== undefined && query.travelers !== String(passengerTotal(value))) return null;
  return value;
}

export function passengerQuery(value: FlightPassengers) {
  return new URLSearchParams({ travelers: String(passengerTotal(value)), adults: String(value.adults), children: String(value.children), infants: String(value.infants) }).toString();
}

export function passengerSummary(value: FlightPassengers) {
  return [[value.adults, "بزرگسال"], [value.children, "کودک"], [value.infants, "نوزاد"]]
    .filter(([count]) => count).map(([count, label]) => `${Number(count).toLocaleString("fa-IR")} ${label}`).join("، ");
}

export function passengerTypes(value: FlightPassengers): PassengerType[] {
  return [...Array<PassengerType>(value.adults).fill("adult"), ...Array<PassengerType>(value.children).fill("child"), ...Array<PassengerType>(value.infants).fill("infant")];
}

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const adultMinimumAge = 12;

export function latestAdultBirthDate(departure: string): string | undefined {
  if (!validDate(departure)) return undefined;
  const year = String(Number(departure.slice(0, 4)) - adultMinimumAge).padStart(4, "0");
  const cutoff = `${year}${departure.slice(4)}`;
  // A leap-day departure can fall in a non-leap birth year at a century boundary.
  return validDate(cutoff) ? cutoff : `${year}-02-28`;
}

export function passengerTypeAt(birth: string, departure: string): PassengerType | null {
  if (!validDate(birth) || !validDate(departure) || birth > departure) return null;
  const age = Number(departure.slice(0, 4)) - Number(birth.slice(0, 4)) - (departure.slice(5) < birth.slice(5) ? 1 : 0);
  return age < 2 ? "infant" : age < adultMinimumAge ? "child" : "adult";
}
