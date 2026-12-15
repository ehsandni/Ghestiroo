import "server-only";
import { z } from "zod";
import { isAvinaTourImage } from "@/lib/catalog-image";
import type { AvinaHotel, AvinaTour } from "./avina-tour-model";

const label = z.string().trim().min(1);
const copy = z.string().catch("");
const id = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
const images = z.array(z.string()).catch([]).transform(values => values.filter(isAvinaTourImage));
const hotelSchema = z.object({
  id, code: copy, title: label, latinTitle: copy, city: copy, country: copy, countryCode: copy,
  stars: z.number().int().min(0).max(5).catch(0), board: copy, address: copy, description: copy,
  rules: copy, refund: copy, amenities: copy, images, profileId: id.nullable().catch(null), profileStatus: copy,
}).transform(hotel => ({
  ...hotel, profileId: ["matched", "published"].includes(hotel.profileStatus) ? hotel.profileId : null,
}));
const legSchema = z.object({
  originName: copy, destinationName: copy, carrierName: copy, serviceNumber: copy,
  departureAt: copy, arrivalAt: copy, cabinClassCode: copy, originAirport: copy, destinationAirport: copy,
  economyBaggageKg: z.number().nonnegative().optional(), businessBaggageKg: z.number().nonnegative().optional(),
  carrierLogoUrl: z.string().regex(/^\/api\/v1\/erp\/airline-logos\/[a-f0-9]{64}$/).optional().catch(undefined),
}).nullable().default(null);
const amount = z.object({ currency: z.string().regex(/^[A-Z]{3}$/), amount: z.string().regex(/^\d{1,15}(?:\.\d{1,5})?$/) });
const optionalNumber = z.number().int().nonnegative().nullish().transform(value => value ?? undefined);
const rate = z.object({
  id: label, group: z.enum(["double", "single", "extra", "child_bed", "child_no_bed", "infant"]),
  total: amount.array().min(1), flight: amount.array().optional(), hotel: amount.array().optional(),
  ageMin: optionalNumber, ageMax: optionalNumber,
});
const option = z.object({
  id: label, stays: z.array(z.object({ hotelId: id, room: copy, board: copy, start: copy, end: copy, nights: optionalNumber })),
  rates: rate.array(),
});
const period = z.object({
  id: label, publicationId: label, resourceId: label, version: z.number().int().nonnegative(),
  start: z.iso.date().nullable(), end: z.iso.date().nullable(), nights: z.number().int().nonnegative(),
  monthly: z.object({ calendar: z.enum(["PERSIAN", "GREGORIAN"]), months: z.array(z.number().int().min(1).max(12)) })
    .nullish().transform(value => value ?? undefined),
  preview: z.boolean(), stopped: z.boolean(), capacity: z.number().int().nonnegative().nullable(),
  outbound: legSchema, returning: legSchema, options: option.array(),
}).refine(value => value.start && value.end ? value.end >= value.start : !!value.monthly);
const tourSchema = z.object({
  id, title: label, englishName: copy, summary: copy, description: copy, kind: z.enum(["tour", "floating-tour"]),
  image: copy.transform(value => isAvinaTourImage(value) || /^\/concepts\/[a-z0-9-]+\.webp$/.test(value) ? value : ""),
  services: z.string().array().catch([]), documents: copy, refund: copy, hotels: hotelSchema.array(),
  itinerary: z.array(z.object({ title: copy, location: copy, description: copy, stayDays: optionalNumber })).catch([]),
  periods: z.array(z.unknown()).transform(rows => rows.flatMap(row => {
    const result = period.safeParse(row);
    return result.success ? [result.data] : [];
  })).refine(rows => rows.length > 0),
});

// Bad rows or dates in one publication must not hide valid sibling offers.
export function publicTours(data: unknown): AvinaTour[] {
  if (!Array.isArray(data)) throw new Error("AVINA_TOURS_INVALID_RESPONSE");
  const rows = data.flatMap(row => {
    const parsed = tourSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
  if (data.length && !rows.length) throw new Error("AVINA_TOURS_INVALID_RESPONSE");
  return rows;
}

export function publicHotel(data: unknown, profileId: string): AvinaHotel | undefined {
  const hotel = hotelSchema.safeParse(data);
  if (hotel.success && hotel.data.profileStatus === "published" && hotel.data.profileId === profileId) return hotel.data;
}
