import { z } from "zod";
import { partySchema, type Party } from "./dated-tour";

/** Public, server-priced tour configuration. Amounts use the catalog currency; no FX conversion. */
export type TourCurrency = "IRT" | "USD" | "EUR";
export const TOUR_PERIODS = [3, 4, 6, 9, 12] as const;
export type TourMonths = typeof TOUR_PERIODS[number];
export type TourAvailability = "available" | "on_request";
export type TourDeparture = {
  id: string; date: string; return_date: string; availability: TourAvailability; capacity: number | null;
};
export type TourTransport = {
  id: string; departure_id: string; transport: "flight" | "train" | "bus";
  title: string; carrier: string; return_carrier: string;
  outbound_number: string; outbound_time: string; outbound_arrival_time: string;
  return_number: string; return_time: string; return_arrival_time: string;
  amount: number; availability: TourAvailability; capacity: number | null;
};
export type TourHotel = {
  id: string; departure_id: string; transport_id: string; hotel_id: string; title: string; image: string;
  stars: number; room: string; board: string; nights: number; amount: number;
  availability: TourAvailability; capacity: number | null;
};
export type TourConfiguration = {
  id: string; title: string; version: number;
  scope: "domestic" | "international"; default_months: TourMonths; months: TourMonths[];
  price_basis: string; valid_until: string;
  visa: { mode: "not_required" | "included" | "separate" | "inquiry"; amount: number };
  departures: TourDeparture[]; transports: TourTransport[]; hotels: TourHotel[];
} & ({ mode: "configurable"; currency: TourCurrency } | { mode: "legacy"; currency: string });
export type TourSelection = { departure: string; transport: string; hotel: string; months: TourMonths; travelers: number; deposit_percent?: number; deposit_amount?: number };
export type TourAmounts = { cash_price: number; down_payment: number; monthly_installment: number; price: number };
export type TourQuote = {
  tour_id: string; version: number; currency: TourCurrency;
  departure: TourDeparture; transport: TourTransport; hotel: TourHotel;
  travelers: number; installment_months: TourMonths; price_basis: string; valid_until: string;
  availability: TourAvailability;
  breakdown: { hotel: number; transport: number; services: number; visa: number; cash_price: number };
  per_person: TourAmounts; total: TourAmounts; fingerprint: string;
  deposit_percent?: number; deposit_amount?: number;
  exchange?: { currency: string; rate: number; updated_at: string; revision: string } | null;
  settlement?: { cash: number; down_payment: number; monthly_installment: number; total: number; months: number; currency: string } | null;
};
export type TourRequestPayload = {
  tour_id: string; departure_id: string; transport_id: string; hotel_option_id: string;
  installment_months: TourMonths; travelers: number; accepted_fingerprint: string; submission_key: string; deposit_percent?: number; deposit_amount?: number;
  party?: Party;
};

const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const label = z.string().max(10_000);
const amount = z.number().int().min(0).max(9_000_000_000_000);
const positiveAmount = amount.positive();
const months = z.union([z.literal(3), z.literal(4), z.literal(6), z.literal(9), z.literal(12)]);
const currency = z.enum(["IRT", "USD", "EUR"]);
const availability = z.enum(["available", "on_request"]);
const capacity = amount.nullable();
const day = z.string().refine(value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
});
const optionalDay = z.union([day, z.literal("")]);
const departureSchema = z.object({ id: identifier, date: day, return_date: optionalDay, availability, capacity });
const transportSchema = z.object({
  id: identifier, departure_id: identifier, transport: z.enum(["flight", "train", "bus"]), title: label,
  carrier: label, return_carrier: label, outbound_number: label, outbound_time: label,
  outbound_arrival_time: label, return_number: label, return_time: label, return_arrival_time: label,
  amount: positiveAmount, availability, capacity,
});
const hotelSchema = z.object({
  id: identifier, departure_id: identifier, transport_id: z.union([identifier, z.literal("")]), hotel_id: identifier,
  title: label, image: z.string().max(100), stars: z.number().int().min(0).max(5), room: label, board: label,
  nights: positiveAmount, amount: positiveAmount, availability, capacity,
});
const configurationSchema = z.object({
  id: identifier, title: label, version: z.number().int().positive(), mode: z.enum(["configurable", "legacy"]),
  scope: z.enum(["domestic", "international"]), currency: z.string().max(16), default_months: months, months: z.array(months).min(1).max(5),
  price_basis: label, valid_until: optionalDay,
  visa: z.object({ mode: z.enum(["not_required", "included", "separate", "inquiry"]), amount }),
  departures: z.array(departureSchema).max(500), transports: z.array(transportSchema).max(500), hotels: z.array(hotelSchema).max(500),
}).refine(value => value.months.includes(value.default_months)
  && new Set(value.months).size === value.months.length
  && (value.mode === "legacy" || (value.scope === "domestic" ? value.currency === "IRT" : ["USD", "EUR"].includes(value.currency))));
const amountsSchema = z.object({ cash_price: positiveAmount, down_payment: positiveAmount, monthly_installment: positiveAmount, price: positiveAmount });
const quoteSchema = z.object({
  tour_id: identifier, version: z.number().int().positive(), currency, departure: departureSchema, transport: transportSchema, hotel: hotelSchema,
  travelers: z.number().int().min(1).max(9), installment_months: months, price_basis: label, valid_until: day, availability,
  breakdown: z.object({ hotel: positiveAmount, transport: positiveAmount, services: amount, visa: amount, cash_price: positiveAmount }),
  per_person: amountsSchema, total: amountsSchema, fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  deposit_amount: positiveAmount.optional(),
  deposit_percent: z.number().int().min(30).max(90).optional(),
  exchange: z.object({ currency: z.string(), rate: positiveAmount, updated_at: z.string(), revision: z.string() }).nullable().optional(),
  settlement: z.object({ cash: positiveAmount, down_payment: positiveAmount, monthly_installment: positiveAmount, total: positiveAmount, months, currency: z.literal("IRT") }).nullable().optional(),
}).refine(value => {
  const p = value.per_person, b = value.breakdown;
  return value.transport.departure_id === value.departure.id && value.hotel.departure_id === value.departure.id
    && (!value.hotel.transport_id || value.hotel.transport_id === value.transport.id)
    && b.hotel === value.hotel.amount && b.transport === value.transport.amount
    && b.cash_price === b.hotel + b.transport + b.services + b.visa && b.cash_price === p.cash_price
    && p.price === p.down_payment + value.installment_months * p.monthly_installment
    && (Object.keys(p) as (keyof TourAmounts)[]).every(key => value.total[key] === p[key] * value.travelers);
});
const requestSchema = z.object({
  tour_id: identifier, departure_id: identifier, transport_id: identifier, hotel_option_id: identifier,
  installment_months: months, travelers: z.number().int().min(1).max(9),
  accepted_fingerprint: z.string().regex(/^[a-f0-9]{64}$/), submission_key: z.string().regex(/^[a-zA-Z0-9-]{16,64}$/),
  deposit_amount: positiveAmount.optional(),
  deposit_percent: z.number().int().min(30).max(90).optional(),
  party: partySchema.optional(),
});

export const isTourIdentifier = (value: string) => identifier.safeParse(value).success;
export function parseTourConfiguration(value: unknown): TourConfiguration | null {
  const result = configurationSchema.safeParse(value);
  return result.success ? result.data as TourConfiguration : null;
}
export function parseTourQuote(value: unknown): TourQuote | null {
  const result = quoteSchema.safeParse(value);
  return result.success ? result.data : null;
}
export function parseTourRequest(value: unknown): TourRequestPayload | null {
  const result = requestSchema.safeParse(value);
  return result.success ? result.data : null;
}
