import { afterEach, expect, it, vi } from "vitest";
import { dateValue, filtersFrom, localLink, normalizeContent, normalizeTours, paymentFor, selectTours, tourUrl } from "@/app/tours/tour-model";
import { loadTours } from "@/app/tours/tour-data";
import { toursPreview } from "@/lib/tours-preview";
import type { PublishedRecord } from "@/lib/public-catalog";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TourRating } from "@/app/tours/tour-rating";

const record = (details: Record<string, unknown> = {}, currency = "EUR"): PublishedRecord => ({ id: "tour-1", title: "تور آزمون", currency, price: 1360,
  details: { scope: "international", price_mode: "installments", installment_months: 12, down_payment: 400, monthly_payment: 80, price_basis: "هر نفر در اتاق دوتخته", price_valid_until: "2030-12-31", ...details } });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("renders only an explicit valid tour rating and labels it separately from hotel stars", () => {
  const markup=renderToStaticMarkup(createElement(TourRating,{value:3}));
  expect(markup).toContain('aria-label="امتیاز تور: ۳ از ۵ ستاره"');
  expect(markup).toContain("★★★"); expect(markup).toContain("☆☆");
  for(const value of [undefined,0,6,1.5])expect(renderToStaticMarkup(createElement(TourRating,{value}))).toBe("");
});
it("keeps the tour rating independent from the hotel's stars", () => {
  const items = normalizeTours({items:[record({tour_rating:"4",hotel_stars:"5"}),record({tour_rating:"6",hotel_stars:"3"})],fields:[]},[],"2030-01-01");
  expect(items[0]).toMatchObject({tourRating:4,stars:"5"});
  expect(items[1]).toMatchObject({tourRating:0,stars:"3"});
});
it("shows precisely one down payment plus 12 equal installments", () => {
  expect(paymentFor(record(), "2030-01-01")).toMatchObject({ total: 1360, down: 400, monthly: 80, currency: "EUR" });
  expect(paymentFor(record({}, "USD"), "2030-01-01")?.currency).toBe("USD");
  expect(paymentFor(record({ scope: "domestic" }, "IRT"), "2030-01-01")?.currency).toBe("IRT");
});
it.each([
  { monthly_payment: 79 }, { down_payment: -1 }, { monthly_payment: 1.5 }, { installment_months: 6 },
  { price_valid_until: "2029-12-31" }, { price_valid_until: "2030-02-31" }, { price_valid_until: "" }, { price_basis: "" }, { price_mode: "inquiry" },
])("does not advertise an invalid, expired or incomplete offer: %j", (details) => {
  expect(paymentFor(record(details), "2030-01-01")).toBeNull();
});
it("never guesses currency conversion or an installment from the old total price", () => {
  expect(paymentFor(record({}, "IRT"), "2030-01-01")).toBeNull();
  expect(paymentFor(record({ scope: "domestic" }, "USD"), "2030-01-01")).toBeNull();
  expect(paymentFor(record({ price_mode: undefined }), "2030-01-01")).toBeNull();
});
it("supports header and home scope links and resets incompatible currencies", () => {
  expect(filtersFrom({ type: "domestic", currency: "EUR" })).toMatchObject({ type: "domestic", currency: "" });
  expect(filtersFrom({ scope: "international" }).type).toBe("international");
  expect(selectTours(toursPreview, filtersFrom({ type: "domestic" })).items.map((tour) => tour.destination)).toEqual(["کیش"]);
  const inquiry = { ...toursPreview[2], payment: null };
  expect(selectTours([inquiry], filtersFrom({ type: "domestic" })).total).toBe(1);
});
it("normalizes Persian search, Arabic digits, featured booleans and unknown parameters", () => {
  expect(selectTours(toursPreview, filtersFrom({ destination: "كيش" })).total).toBe(1);
  expect(filtersFrom({ budget: "۱٬۵۰۰٬۰۰۰", featured: "false", page: "-1", type: ["domestic", "international"] })).toMatchObject({ budget: 1500000, featured: false, page: 1, type: "all" });
});
it("does not compare USD, EUR and toman together", () => {
  expect(selectTours(toursPreview, filtersFrom({ sort: "monthly" })).issues).toHaveLength(1);
  expect(selectTours(toursPreview, filtersFrom({ budget: "100" })).items).toEqual([]);
  expect(selectTours(toursPreview, filtersFrom({ budget: "60", currency: "USD" })).items.map((i) => i.destination)).toEqual(["استانبول"]);
  expect(selectTours(toursPreview, filtersFrom({ currency: "EUR", sort: "monthly" })).items.map((i) => i.destination)).toEqual(["آنتالیا"]);
});
it("checks both per-person payment limits in the same explicit currency", () => {
  expect(selectTours(toursPreview, filtersFrom({ downBudget: "۳۰۰", currency: "USD", budget: "۵۰" })).items.map(i => i.destination)).toEqual(["استانبول"]);
  expect(selectTours(toursPreview, filtersFrom({ downBudget: "299", currency: "USD" })).total).toBe(0);
  expect(selectTours(toursPreview, filtersFrom({ downBudget: "400" })).issues).toContain("برای فیلتر یا مرتب‌سازی مبلغ، واحد پول را انتخاب کنید.");
  expect(selectTours(toursPreview, filtersFrom({ downBudget: "-1", currency: "EUR" })).issues).toContain("سقف پیش‌پرداخت باید عدد صحیح و نامنفی باشد.");
  expect(selectTours([{ ...toursPreview[0], payment: null }], filtersFrom({ priced: "1" })).total).toBe(0);
});
it("bounds travelers, supports Persian digits, and preserves the added search parameters", () => {
  expect(filtersFrom({ travelers: "۳" }).travelers).toBe(3);
  for (const travelers of ["-1", "1.5", "invalid"]) expect(filtersFrom({ travelers }).travelers).toBe(1);
  expect(filtersFrom({ travelers: "99" }).travelers).toBe(9);
  const filters = filtersFrom({ travelers: "4", downBudget: "300", currency: "USD", available: "1", priced: "1" });
  expect(filtersFrom(Object.fromEntries(new URL(tourUrl(filters), "http://local").searchParams))).toEqual(filters);
  expect(tourUrl(filtersFrom({}))).toBe("/tours");
});
it("matches dates and group capacity on the same departure without inventing unknown inventory", () => {
  const items = normalizeTours({ items: [record({ departures: [
    { departure: "2030-04-01", availability: "available", capacity: 2 },
    { departure: "2030-06-01", availability: "available", capacity: 8 },
  ] })], fields: [] }, [], "2030-01-01");
  expect(items[0].departures[0].capacity).toBe(2);
  expect(selectTours(items, filtersFrom({ date: "2030-04-01", until: "2030-04-01", travelers: "3" })).total).toBe(0);
  expect(selectTours(items, filtersFrom({ date: "2030-04-01", travelers: "3" })).items[0].departures[0].date).toBe("2030-06-01");
  expect(selectTours(items, filtersFrom({ travelers: "9" })).total).toBe(0);
  for (const departure of [{ date: "2030-04-01", returnDate: "", availability: "on_request", capacity: 1 }, { date: "2030-04-01", returnDate: "", availability: "available", capacity: 0 }]) {
    expect(selectTours([{ ...items[0], departures: [departure] }], filtersFrom({ travelers: "9" })).total).toBe(1);
  }
  expect(selectTours(toursPreview, filtersFrom({ travelers: "9" })).total).toBe(3);
  expect(selectTours(toursPreview, filtersFrom({ available: "1" })).total).toBe(0);
});
it.each(["-10", "1.5", "not-a-number", "9999999999999"])("rejects invalid budgets instead of silently dropping them: %s", (budget) => {
  expect(selectTours(toursPreview, filtersFrom({ budget, currency: "EUR" })).issues).toContain("سقف قسط ماهانه باید عدد صحیح و نامنفی باشد.");
});
it("filters only an eligible departure inside the same date range", () => {
  const catalog = { items: [record({ departures: [
    { departure: "2029-12-31" }, { departure: "2030-03-01", availability: "sold_out" },
    { departure: "2030-02-01", booking_deadline: "2029-12-31" }, { departure: "2030-04-01", availability: "available" },
    { departure: "2030-06-01", availability: "on_request" },
  ] })], fields: [] };
  const items = normalizeTours(catalog, [], "2030-01-01");
  expect(items[0].departures.map((d) => d.date)).toEqual(["2030-04-01", "2030-06-01"]);
  expect(selectTours(items, filtersFrom({ date: "2030-04-15", until: "2030-05-15" })).total).toBe(0);
  expect(selectTours(items, filtersFrom({ date: "2030-04-01", until: "2030-04-01" })).total).toBe(1);
  expect(selectTours(items, filtersFrom({ date: "2030-05-01", until: "2030-04-01" })).issues).toHaveLength(1);
});
it("resolves published relation labels, ignores unknown scope and renders public custom fields", () => {
  const items = normalizeTours({ items: [record({ destination: "city", internal_note: "secret", custom_tag: "a" }), record({ scope: "invalid" })], fields: [{ key: "custom_tag", label: "نوع سفر", type: "select", options: [["a", "خانوادگی"]], custom: true }] }, [{ id: "city", title: "استانبول", price: 0, currency: "IRT", details: {} }], "2030-01-01");
  expect(items).toHaveLength(1); expect(items[0].destination).toBe("استانبول");
  expect(items[0].custom).toEqual([{ label: "نوع سفر", value: "خانوادگی" }]);
  expect(JSON.stringify(items)).not.toContain("secret");
});
it("paginates deterministically and preserves filters in shareable links", () => {
  const result = selectTours(toursPreview, filtersFrom({ page: "99" }), 2);
  expect(result).toMatchObject({ page: 2, pages: 2, total: 3 });
  const url = new URL(tourUrl(filtersFrom({ type: "international", featured: "1", currency: "EUR", sort: "monthly" }), { page: 2 }), "http://local");
  expect(Object.fromEntries(url.searchParams)).toMatchObject({ type: "international", featured: "1", currency: "EUR", sort: "monthly", page: "2" });
});
it("normalizes editorial content and rejects executable or external call-to-action URLs", () => {
  expect(localLink("javascript:alert(1)")).toBe(""); expect(localLink("//other.test")).toBe(""); expect(localLink("/\\other.test")).toBe("");
  expect(localLink("/contact")).toBe("/contact");
  const sections = normalizeContent([record({ scope: "domestic", section: "faq", entries: [{ title: "پرسش", body: "پاسخ" }], internal_note: "secret" })]);
  expect(sections[0]).toMatchObject({ scope: "domestic", section: "faq", entries: [{ title: "پرسش", body: "پاسخ" }] });
  expect(dateValue("2026-02-30")).toBe("");
});
it("never substitutes sample tours on a configured API failure", async () => {
  vi.stubEnv("ADMIN_API_ORIGIN", "http://admin.test");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  expect(await loadTours()).toMatchObject({ items: [], preview: false, unavailable: true });
});
it("keeps an empty published catalog empty", async () => {
  vi.stubEnv("ADMIN_API_ORIGIN", "http://admin.test");
  vi.stubGlobal("fetch", vi.fn(async (url: URL) => Response.json(
    url.pathname === "/internal/avina/tours" ? { data: [] } : { items: [], fields: [] },
  )));
  expect(await loadTours()).toMatchObject({ items: [], preview: false, unavailable: false, incomplete: false });
});
it("applies dates, hotel class and airline to the same Avina departure", () => {
  const item = {
    ...toursPreview[0], id: "avina-fixture", scope: "international" as const, payment: null,
    avina: { preview: false, periods: [
      { departure: {date: "2099-03-01", returnDate: "2099-03-08", availability: "on_request", capacity: 4},
        destination: "آنتالیا ترکیه", origin: "تهران", carriers: ["آزمون یک"], hotels: [{stars: "4", board: "BB"}],
        currencies: ["EUR"], days: 8, transport: "flight" },
      { departure: {date: "2099-03-08", returnDate: "2099-03-15", availability: "on_request", capacity: 8},
        destination: "آنتالیا ترکیه", origin: "تهران", carriers: ["آزمون دو"], hotels: [{stars: "5", board: "HB"}],
        currencies: ["USD"], days: 8, transport: "flight" },
    ] },
  };
  const first = {destination: "آنتالیا", date: "2099-03-01", until: "2099-03-01"};
  expect(selectTours([item], filtersFrom({...first, stars: "5"})).total).toBe(0);
  expect(selectTours([item], filtersFrom({...first, stars: "4", carrier: "آزمون دو"})).total).toBe(0);
  expect(selectTours([item], filtersFrom({...first, stars: "4", currency: "USD"})).total).toBe(0);
  expect(selectTours([item], filtersFrom({...first, stars: "4", currency: "EUR"})).items[0].departures.map(row => row.date)).toEqual(["2099-03-01"]);
});
