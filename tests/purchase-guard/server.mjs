// Run a production snapshot with disposable accounts; never load the project's .env or data.
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { basename, delimiter, dirname, join, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import argon2 from "argon2";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const port = Number(process.env.PORT || 3167), origin = process.env.PURCHASE_TEST_ORIGIN || `http://127.0.0.1:${port}`;
const externalBackend = process.env.PURCHASE_TEST_EXTERNAL_BACKEND === "true";
const snapshot = join(root, ".next/standalone"), temporary = await mkdtemp(join(tmpdir(), "ghestiroo-purchase-"));
await cp(snapshot, temporary, { recursive: true, dereference: true, filter: source => {
  const path = relative(snapshot, source);
  // Standalone dependency junctions on Windows lead back into pnpm's entire
  // graph. Link the exact installed dependencies instead of copying them twice.
  if (process.platform === "win32" && path === "node_modules") return false;
  return path !== "data" && !path.startsWith(`data${sep}`) && !basename(source).startsWith(".env");
} });
// NODE_PATH cannot resolve native ESM imports such as pg in a Webpack build.
// This junction shares dependencies only; env and customer data remain isolated.
if (process.platform === "win32") await symlink(join(root, "node_modules"), join(temporary, "node_modules"), "junction");
// The disposable snapshot isolates env/data, not dependency versions. pnpm's
// Linux links may lose resolution after flattening the traced standalone tree;
// allow fallback to this checkout's exact installed runtime dependencies.
const require = createRequire(import.meta.url);
const runtimeDependencies = [dirname(dirname(require.resolve("next/package.json"))), join(root, "node_modules/.pnpm/node_modules"), join(root, "node_modules")].join(delimiter);
await cp(join(root, ".next/static"), join(temporary, ".next/static"), { recursive: true });
await cp(join(root, "public"), join(temporary, "public"), { recursive: true });
await mkdir(join(temporary, "data/account-profiles"), { recursive: true });
const complete = { address: "تهران، خیابان نمونه، پلاک 12", postalCode: "0123456789", birthDate: "1375/06/15", gender: "female", nationalId: "0012345679" };
const empty = Object.fromEntries(Object.keys(complete).map(key => [key, ""]));
const passwordHash = await argon2.hash("PurchaseTest123", { type: argon2.argon2id });
const users = ["complete", "incomplete", "broken"].map(id => ({ id: `purchase-${id}`, email: `${id}@example.test`, name: "Purchase Test", passwordHash, sessionVersion: 0, mfaEnabled: false, createdAt: new Date().toISOString() }));
await writeFile(join(temporary, "data/users.json"), JSON.stringify({ users }));
for (const user of users) await writeFile(join(temporary, "data/account-profiles", createHash("sha256").update(user.id).digest("hex") + ".json"), JSON.stringify({ version: user.id.endsWith("broken") ? 99 : 1, profile: user.id.endsWith("complete") && !user.id.endsWith("incomplete") ? complete : empty }));

const station = (id, city) => ({ id, title: city, city, aliases: "" });
const railQuote = { principal: 2_000_000, upfront_extras: 0, down_payment: 600_000, monthly_installment: 277_334, months: 6, total: 2_264_004, currency: "IRT" };
const rail = { id: "rail-one", version: 1, title: "قطار آزمایشی", origin: station("a", "تهران"), destination: station("b", "مشهد"), carrier: { id: "c", title: "شرکت آزمایشی" }, vehicle: { id: "v", title: "قطار آزمایشی", number: "1", wagon: "compartment", beds: 4, grade: "آزمایشی", amenities: "برق" }, departure: "2030-01-10", time: "21:00", arrival_date: "2030-01-11", arrival: "08:00", duration_minutes: 660, days: 1, availability: "available", quota: "general", capacity: 12, private_compartment: true, policy: null, adult_quote: railQuote, adult_quotes: { "6": railQuote }, fare_available: { adults: true, children: true, infants: true, infant_seats: true }, extras: [], stops: [], catering: "", luggage: "", documents: "", station_rules: "", refund_rules: "", change_rules: "", body: "", image: "", alt: "", price_valid_until: "2030-01-10" };
const place = (id, city) => ({ id, title: city, city_id: id, city, address: "آزمایشی", timezone: "Asia/Tehran", country: "IR" });
const bus = { id: "bus-one", revision: "v1", title: "اتوبوس آزمایشی", scope: "domestic", company: { id: "company", title: "شرکت آزمایشی" }, vehicle: null, origin: place("tehran", "تهران"), destination: place("isfahan", "اصفهان"), boarding: null, alighting: null, departure: "2030-01-10T20:00:00Z", departure_date: "2030-01-10", arrival: "2030-01-11T02:00:00Z", arrival_approximate: true, duration_minutes: 360, availability: "available", capacity: 6, inventory_mode: "manual", inventory_updated: null, inventory_until: null, layout: null, seat_states: [], max_passengers: 6, policy: null, currency: "IRT", unit_quote: null, extras: [], amenities: [], terms: {}, stops: [] };
const flight = { id: "flight-one", version: 1, title: "پرواز آزمایشی", price: 12000000, currency: "IRT", details: { scope: "domestic", transport: "flight", origin: "تهران", destination_text: "کیش", origin_airport: "THR", destination_airport: "KIH", departure: "2030-01-10", time: "08:00", arrival: "10:00", down_payment: 3000000, monthly_installment: 750000, installment_months: 12, availability: "available", luggage: 25 } };
// One complete, selectable tour for exercising the actual guarded request button.
// Pricing/persistence correctness belongs to the real admin-backed tour suite.
const tour = { id: "tour-one", version: 1, title: "تور داخلی آزمایشی", price: 15039996, currency: "IRT", details: {
  scope: "domestic", transport: "flight", origin: "تهران", summary: "تور نمونه برای آزمون دسترسی به ثبت درخواست", duration: 3, nights: 2,
  price_mode: "configurable", price_basis: "هر نفر در اتاق دوتخته", price_valid_until: "2030-01-10",
  departures: [{ external_id: "D1", departure: "2030-01-10", return_date: "2030-01-12", availability: "available", capacity: 9 }],
} };
const tourConfiguration = { id: tour.id, title: tour.title, version: 1, mode: "configurable", scope: "domestic", currency: "IRT",
  default_months: 12, months: [3, 4, 6, 9, 12], price_basis: tour.details.price_basis, valid_until: "2030-01-10", visa: { mode: "not_required", amount: 0 },
  departures: [{ id: "D1", date: "2030-01-10", return_date: "2030-01-12", availability: "available", capacity: 9 }],
  transports: [{ id: "T1", departure_id: "D1", transport: "flight", title: "پرواز رفت‌وبرگشت آزمایشی", carrier: "شرکت آزمایشی", return_carrier: "شرکت آزمایشی",
    outbound_number: "101", outbound_time: "08:00", outbound_arrival_time: "10:00", return_number: "102", return_time: "18:00", return_arrival_time: "20:00", amount: 4_000_000, availability: "available", capacity: 9 }],
  hotels: [{ id: "H1", departure_id: "D1", transport_id: "T1", hotel_id: "hotel-one", title: "هتل آزمایشی", image: "", stars: 4,
    room: "اتاق دوتخته", board: "BB", nights: 2, amount: 6_000_000, availability: "available", capacity: 9 }],
};
function tourQuote(search) {
  const months = Number(search.get("months")), travelers = Number(search.get("travelers"));
  if (search.get("departure") !== "D1" || search.get("transport") !== "T1" || search.get("hotel") !== "H1"
    || !tourConfiguration.months.includes(months) || !Number.isInteger(travelers) || travelers < 1 || travelers > 9) return null;
  const monthly = Math.round(10_000_000 * 70 * (100 + 6 * months) / (10_000 * months));
  const perPerson = { cash_price: 10_000_000, down_payment: 3_000_000, monthly_installment: monthly, price: 3_000_000 + months * monthly };
  const quote = { tour_id: tour.id, version: 1, currency: "IRT", departure: tourConfiguration.departures[0], transport: tourConfiguration.transports[0], hotel: tourConfiguration.hotels[0],
    travelers, installment_months: months, price_basis: tourConfiguration.price_basis, valid_until: tourConfiguration.valid_until, availability: "available",
    breakdown: { hotel: 6_000_000, transport: 4_000_000, services: 0, visa: 0, cash_price: 10_000_000 },
    per_person: perPerson, total: Object.fromEntries(Object.entries(perPerson).map(([key, value]) => [key, value * travelers])) };
  return { ...quote, fingerprint: createHash("sha256").update(JSON.stringify(quote)).digest("hex") };
}
const backend = createServer((request, response) => {
  const url = new URL(request.url, "http://127.0.0.1"), path = url.pathname;
  let data = { items: [], fields: [] };
  if (path === "/internal/trains") data = { offers: [rail], content: [], today: new Date().toISOString().slice(0, 10), car_transport: false };
  if (path === "/internal/buses/catalog") data = { offers: [bus], content: [] };
  if (path === "/internal/catalog/tickets") data = { items: [flight], fields: [] };
  if (path === "/internal/catalog/tours") data = { items: [tour], fields: [] };
  if (path === "/api/public/tours/tour-one/configuration") data = tourConfiguration;
  if (path === "/api/public/tours/tour-one/quote") {
    data = tourQuote(url.searchParams);
    if (!data) { response.writeHead(422, { "Content-Type": "application/json" }); response.end(JSON.stringify({ detail: "انتخاب تور آزمایشی معتبر نیست." })); return; }
  }
  if (path === "/internal/hotels") data = { today: "2026-10-12", stay: { checkin: "2030-01-10", checkout: "2030-01-12", rooms: 1, guests: 2, nights: 2 }, items: [{ id: "hotel-one", version: 1, title: "هتل آزمایشی", scope: "domestic", city: "کیش", province: "هرمزگان", country: "", address: "آزمایشی", stars: 4, amenities: "", gallery: [], rooms: [{ external_id: "double", room: "اتاق دوتخته", occupancy: 2, availability: "on_request", requestable: true, plans: [], currency: "IRT", starts: "2030-01-01", ends: "2030-12-31", board: "صبحانه" }] }] };
  if (path === "/internal/catalog/hotels" || path === "/internal/catalog/visas") data = { items: [{ id: "service-one", title: "خدمت آزمایشی", price: 1000000, currency: "IRT", details: { scope: "domestic" } }], fields: [{ key: "title", label: "عنوان", type: "text", options: [], custom: false }] };
  if (path === "/internal/customer/requests") data = { requests: [] };
  if (path === "/internal/customer/cases") data = { cases: [], notifications: [], bank: {} };
  response.writeHead(200, { "Content-Type": "application/json" }); response.end(JSON.stringify(data));
});
if (!externalBackend) await new Promise(resolve => backend.listen(3168, "127.0.0.1", resolve));
const child = spawn(process.execPath, [join(temporary, "server.js")], { cwd: temporary, stdio: "inherit", env: {
  ...process.env, NODE_ENV: "production", HOSTNAME: process.env.PURCHASE_TEST_HOST || "127.0.0.1", PORT: String(port), PGHOST: "", DATABASE_URL: "",
  NODE_PATH: runtimeDependencies,
  SESSION_SECRET: externalBackend ? process.env.SESSION_SECRET : "purchase-test-only-secret-with-32-characters", AUTH_ALLOWED_ORIGINS: origin, AUTH_SECURE_COOKIES: "false",
  ADMIN_API_ORIGIN: externalBackend ? process.env.ADMIN_API_ORIGIN : "http://127.0.0.1:3168", ADMIN_BRIDGE_SECRET: externalBackend ? process.env.ADMIN_BRIDGE_SECRET : "purchase-test-only-bridge-secret", SMS_DRIVER: "console", SMS_TEST_MODE: "true",
} });
let stopping = false;
async function stop() {
  if (stopping) return; stopping = true; child.kill(); backend.close();
  if (resolve(temporary).startsWith(resolve(tmpdir()) + sep) && basename(temporary).startsWith("ghestiroo-purchase-")) await rm(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  process.exit();
}
process.on("SIGTERM", stop); process.on("SIGINT", stop); child.on("exit", stop);
