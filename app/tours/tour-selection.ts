import type { TourConfiguration, TourSelection } from "@/lib/tour-configuration";

type Query = Record<string, string | string[] | undefined>;
export function selectionFor(config: TourConfiguration, query: Query): TourSelection {
  const count = typeof query.travelers === "string" && /^[1-9]$/.test(query.travelers) ? Number(query.travelers) : 1;
  const eligible = (option: { capacity: number | null; availability: string }) => option.capacity === null || option.capacity >= count;
  const departures = config.departures.filter(eligible);
  const departure = departures.find(d => d.id === query.departure)?.id || departures.find(d => d.date === query.date)?.id || departures[0]?.id || "";
  const transports = config.transports.filter(t => t.departure_id === departure && eligible(t));
  const transport = transports.find(t => t.id === query.transport)?.id || (transports.length === 1 ? transports[0].id : "");
  const hotels = config.hotels.filter(h => h.departure_id === departure && (!h.transport_id || h.transport_id === transport) && eligible(h));
  const hotel = transport ? hotels.find(h => h.id === query.hotel)?.id || (hotels.length === 1 ? hotels[0].id : "") : "";
  const months = config.months.find(m => String(m) === query.months) || config.default_months;
  const percent = Number(query.deposit_percent);
  const amount = typeof query.deposit_amount==="string" && /^[1-9]\d{0,12}$/.test(query.deposit_amount) && Number(query.deposit_amount)<=9_000_000_000_000 ? Number(query.deposit_amount) : undefined;
  return { departure, transport, hotel, months, travelers: count, ...(amount ? {deposit_amount:amount} : {}), ...(Number.isInteger(percent) && percent >= 30 && percent <= 90 ? { deposit_percent: percent } : {}) };
}

export function selectionQuery(selection: TourSelection) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(selection)) if (value !== "") query.set(key, String(value));
  return query.toString();
}
