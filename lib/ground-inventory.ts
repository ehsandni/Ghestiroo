import "server-only";
import { createHash } from "node:crypto";
import type { BusOffer, Place } from "@/app/buses/model";
import type { Offer as TrainOffer, Station } from "@/app/trains/train-model";
import { readPublicCatalog, type PublishedRecord } from "./public-catalog";
import { localInstant, type Clocks } from "./ticket-time";
import { normalizePlace } from "./travel-discovery";

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const key = (...parts: string[]) => createHash("sha256").update(JSON.stringify(parts.map(normalizePlace))).digest("hex").slice(0, 32);
function positive(value: unknown) {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof parsed === "number" && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function readTicket(row: PublishedRecord, carriers: Map<string, PublishedRecord>, mode: "bus" | "train", clocks: Clocks) {
  const d = row.details;
  if (d.transport !== mode || (d.scope !== "domestic" && d.scope !== "international")
    || d.availability === "closed" || d.availability === "sold_out") return null;
  const from = text(d.origin), to = text(d.destination_text);
  const suffix = mode === "train" ? "station" : "terminal";
  const start = text(d["origin_" + suffix]), end = text(d["destination_" + suffix]);
  const date = text(d.departure), time = text(d.time);
  const fromZone = text(d.origin_timezone) || "Asia/Tehran";
  const toZone = text(d.destination_timezone) || "Asia/Tehran";
  const instant = localInstant(date, time, fromZone, clocks);
  if (!from || !to || !start || !end || instant == null || instant <= Date.now()) return null;
  const arrivalDate = text(d.arrival_date);
  const arrivalTime = localInstant(arrivalDate || date, text(d.arrival), toZone, clocks);
  const arrive = arrivalTime != null && arrivalTime > instant ? arrivalTime : null;
  const arrival = arrive ? text(d.arrival) : "";
  const duration = arrive && arrivalDate ? (arrive - instant) / 60000 : null;
  const carrier = carriers.get(text(d.airline));
  // A base price does not carry a booking policy, seat map or an installment quote.
  // Never send such an ID to the dedicated rail/bus quotation endpoints.
  const inquiry = { amount: row.currency && row.price > 0 ? row.price : undefined, currency: row.currency, instant };
  const shared = {
    id: row.id, title: row.title, scope: d.scope as "domestic" | "international",
    availability: "on_request" as const, capacity: positive(d.capacity), inquiry, policy: null,
    discovery_image: text(d.discovery_image), featured: d.featured === true,
  };
  return { shared, version: row.version, d, from, to, start, end, date, time, instant, arrive, arrival, arrivalDate, duration, fromZone, toZone,
    company: { id: carrier?.id || key(mode, row.title), title: carrier?.title || row.title, image: text(carrier?.details.image) },
    luggage: positive(d.luggage) ? Number(d.luggage).toLocaleString("fa-IR") + " کیلوگرم" : "" };
}

type Ticket = NonNullable<ReturnType<typeof readTicket>>;
export async function publishedGroundTickets(mode: "train" | "bus") {
  const { items } = await readPublicCatalog("tickets", "", mode);
  if (!items.length) return [];
  const companies = items.some(item => item.details.airline)
    ? await readPublicCatalog("airlines").catch(() => null) : null;
  const carriers = new Map(companies?.items.map(company => [company.id, company]));
  const clocks: Clocks = new Map();
  return items.map(row => readTicket(row, carriers, mode, clocks)).filter((row): row is Ticket => !!row);
}

function placeIndex(offers: (TrainOffer | BusOffer)[]) {
  const stops = new Map<string, string>();
  const cities = new Map<string, string>();
  for (const offer of offers) for (const stop of [offer.origin, offer.destination]) {
    stops.set(key(stop.city, stop.title), stop.id);
    if ("city_id" in stop) cities.set(key(stop.city), stop.city_id);
  }
  return { station(city: string, title: string): Station {
    const id = key(city, title);
    return { id: stops.get(id) || id, title, city, aliases: "" };
  }, terminal(city: string, title: string, timezone: string, country: string): Place {
    return { ...this.station(city, title), city_id: cities.get(key(city)) || key(city), address: "", timezone, country };
  } };
}

export function mergeTrainTickets(offers: TrainOffer[], tickets: Ticket[]): TrainOffer[] {
  const index = placeIndex(offers);
  const items = new Map(offers.map(offer => [offer.id, offer]));
  for (const { shared, version, d, from, to, start, end, date, time, arrival, arrivalDate, duration, company, luggage } of tickets) {
    if (items.has(shared.id)) continue;
    const compartment = text(d.compartment);
    const beds = ["4", "6"].includes(compartment) ? Number(compartment) : undefined;
    const vehicle = text(d.train_type) || shared.title;
    items.set(shared.id, {
      ...shared, version: version ?? 0, country: text(d.destination_country),
      origin: index.station(from, start), destination: index.station(to, end), carrier: company,
      vehicle: { id: key(vehicle), title: vehicle, number: text(d.train_number), grade: "", amenities: "", beds,
        wagon: compartment === "seat" ? "saloon" : compartment ? "compartment" : "" },
      departure: date, time, arrival_date: arrivalDate, arrival, duration_minutes: duration ?? 0,
      days: arrivalDate && duration ? (Date.parse(arrivalDate) - Date.parse(date)) / 86400000 : 0,
      quota: "general", private_compartment: d.private_compartment === true, adult_quote: null,
      fare_available: { adults: false, children: false, infants: false, infant_seats: false },
      extras: [], stops: [], catering: "", luggage, documents: text(d.documents), station_rules: "",
      refund_rules: text(d.refund_rules), change_rules: "", body: text(d.border_crossing),
      image: "", alt: "", price_valid_until: "",
    });
  }
  return [...items.values()];
}

export function mergeBusTickets(offers: BusOffer[], tickets: Ticket[]): BusOffer[] {
  const index = placeIndex(offers);
  const items = new Map(offers.map(offer => [offer.id, offer]));
  for (const { shared, d, from, to, start, end, date, instant, arrive, duration, fromZone, toZone, company, luggage } of tickets) {
    if (items.has(shared.id)) continue;
    const vehicle = text(d.bus_type);
    items.set(shared.id, {
      ...shared, revision: "", company, vehicle: vehicle ? { id: key(vehicle), title: vehicle, model: "", grade: "" } : null,
      origin: index.terminal(from, start, fromZone, text(d.origin_country)),
      destination: index.terminal(to, end, toZone, text(d.destination_country)),
      boarding: null, alighting: null, departure_date: date, departure: new Date(instant).toISOString(),
      arrival: arrive ? new Date(arrive).toISOString() : null, arrival_approximate: false, duration_minutes: duration,
      inventory_mode: "manual", inventory_updated: null, inventory_until: null, layout: null,
      seat_states: [], max_passengers: 0, currency: shared.inquiry.currency, unit_quote: null, extras: [],
      amenities: [], stops: [], terms: { baggage: luggage, refund: text(d.refund_rules), border_note: text(d.border_crossing) },
    });
  }
  return [...items.values()];
}
