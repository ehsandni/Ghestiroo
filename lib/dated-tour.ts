import { z } from "zod";

export const fareLabels = { double: "بزرگسال در اتاق دوتخته", single: "بزرگسال در اتاق یک‌تخته", extra: "بزرگسال با تخت اضافه", child_bed: "کودک با تخت", child_no_bed: "کودک بدون تخت", infant: "نوزاد" } as const;
export type FareGroup = keyof typeof fareLabels;
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const text = z.string().max(10000);
const amount = z.number().int().min(0).max(9_000_000_000_000);
const months = z.union([z.literal(3), z.literal(4), z.literal(6), z.literal(9), z.literal(12)]);
export const partySchema = z.object({ double: z.number().int().min(0).max(9), single: z.number().int().min(0).max(9), extra: z.number().int().min(0).max(9), child_bed: z.number().int().min(0).max(9), child_no_bed: z.number().int().min(0).max(9), infant: z.number().int().min(0).max(9) }).strict().refine(p => Object.values(p).reduce((a,b) => a+b,0) >= 1 && Object.values(p).reduce((a,b) => a+b,0) <= 9 && p.double+p.single+p.extra > 0);
const currency = z.enum(["IRT", "USD", "EUR", "TRY"]);
const decimal = z.string().regex(/^\d+(?:\.\d{1,2})?$/).max(20).refine(v => Number(v) <= 9_000_000_000_000);
export const componentSchema = z.object({ amount: decimal, currency });
export type MoneyComponent = z.infer<typeof componentSchema>;
export type Party = z.infer<typeof partySchema>;
const components = z.array(componentSchema).min(1).max(4);
const fixedTransport = z.object({id:z.literal("priced-flight"),title:text,transport:z.enum(["flight","train","bus","mixed","own","none"]),carrier:text,return_carrier:text,carrier_image:text,return_carrier_image:text,origin:text,destination:text,origin_airport:text,destination_airport:text,outbound_number:text,outbound_time:text,outbound_arrival_time:text,return_number:text,return_time:text,return_arrival_time:text,travel_class:text,luggage:amount,capacity:z.null()});
export type FixedTourTransport = z.infer<typeof fixedTransport>;
const departure = z.object({ id, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), return_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), capacity: amount.nullable(), availability: z.enum(["available", "on_request", "sold_out", "closed"]), transport:fixedTransport.optional() });
const category = z.object({ group: z.enum(["double", "single", "extra", "child_bed", "child_no_bed", "infant"]), label: text, components });
const hotelInfo = z.object({hotel_id:id,title:text,image:text,stars:z.number().int().min(0).max(5),room:text,board:text,location:text,gallery:z.array(text).max(20).optional(),summary:text.optional(),amenities:text.optional(),rules:text.optional()});
const combinedStay = hotelInfo.extend({destination_id:id,destination:text,nights:z.number().int().min(1).max(90)});
const hotel = hotelInfo.extend({ id, departure_id: id, categories: z.array(category).max(6), stays:z.array(combinedStay).min(2).max(20).optional() });
export const datedConfigurationSchema = z.object({ id, title: text, version: amount.positive(), mode: z.literal("dated"), scope: z.enum(["domestic", "international"]), default_months: months, months: z.array(months).min(1).max(5), price_basis: text, visa: z.object({mode:z.literal("included"),amount:z.literal(0)}), departures: z.array(departure).max(200), hotels: z.array(hotel).max(1000) });
const fx = z.object({currency, rate:z.number().positive(), updated_at:text, revision:text});
export const datedQuoteSchema = z.object({ tour_id:id, version:amount.positive(), mode:z.literal("dated"), departure, hotel, party:partySchema, travelers:z.number().int().min(1).max(9), installment_months:months, deposit_percent:z.number().int().min(30).max(90), deposit_amount:amount.positive().optional(), components,
  lines:z.array(z.object({group:category.shape.group,label:text,count:z.number().int().min(1).max(9),per_person:components,total:components})).min(1).max(6),
  exchange_rates:z.record(z.string(),fx), missing_rates:z.array(currency).max(3), settlement:z.object({cash:amount.positive(),down_payment:amount.positive(),monthly_installment:amount.positive(),total:amount.positive(),months,currency:z.literal("IRT")}).nullable(), fingerprint:z.string().regex(/^[a-f0-9]{64}$/),
}).refine(q => q.travelers===Object.values(q.party).reduce((a,b)=>a+b,0) && q.hotel.departure_id===q.departure.id && q.lines.every(l=>q.party[l.group]===l.count));
export type DatedConfiguration = z.infer<typeof datedConfigurationSchema>;
export type DatedQuote = z.infer<typeof datedQuoteSchema>;
const labels: Record<string,string> = {IRT:"تومان",USD:"$",EUR:"€",TRY:"₺"};
export function mixedMoney(parts:MoneyComponent[]) { return [...parts].sort((a,b)=>Number(a.currency==="IRT")-Number(b.currency==="IRT")).map(p=>p.currency==="IRT"?`${Number(p.amount).toLocaleString("fa-IR",{maximumFractionDigits:2})} تومان`:`${labels[p.currency]}${Number(p.amount).toLocaleString("fa-IR",{maximumFractionDigits:2})}`).join(" + "); }
