import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { readBuses } from "@/app/buses/data";
import { BusBrowser } from "@/app/buses/bus-browser";
import { readTrains } from "@/app/trains/train-data";
import { TrainBrowser } from "@/app/trains/train-browser";
import { PhoneRoutes } from "@/components/phone-home-results";
import { loadHomeDiscovery } from "@/lib/home-discovery-data";
import { loadHomeGroundPicks } from "@/lib/home-ground-picks-data";
import { flightToday } from "@/lib/flights";

const view = vi.hoisted(() => ({ phone: false }));
vi.mock("@/components/use-phone-layout", () => ({ usePhoneLayout: () => view.phone }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/purchase-guard", () => ({
  usePurchaseGuard: () => ({ pending: false, run: () => { throw Error("No booking for a base fare"); } }),
}));

const ticket = (transport: "bus" | "train", extra: Record<string, unknown> = {}) => ({
  id: (transport === "train" ? "a" : "b").repeat(32), version: 2, price: 1500000, currency: "IRT",
  title: "تهران به مشهد",
  details: { transport, scope: "domestic", origin: "تهران", destination_text: "مشهد", capacity: 3,
    departure: "2099-12-10", time: "09:30", arrival_date: "2099-12-10", arrival: "19:00",
    ...(transport === "train" ? { origin_station: "راه‌آهن تهران", destination_station: "راه‌آهن مشهد", train_number: "222" }
      : { origin_terminal: "پایانهٔ جنوب", destination_terminal: "پایانهٔ مشهد", bus_type: "VIP" }),
    ...extra },
});

function upstream(extra: Record<string, unknown> = {}, schedules = true) {
  vi.stubEnv("ADMIN_API_ORIGIN", "http://admin.test");
  vi.stubGlobal("fetch", vi.fn(async (value: string | URL) => {
    const url = new URL(value);
    const path = url.pathname;
    if (path === "/internal/catalog/tickets") {
      const mode = url.searchParams.get("transport");
      if (mode !== "bus" && mode !== "train") throw Error("Expected one transport");
      const item = ticket(mode, extra);
      return Response.json({ items: [item, item, { ...ticket(mode, { time: "29:30" }), id: "invalid" }], fields: [] });
    }
    if (path.endsWith("-picks")) return Response.json({ version: 1, groups: [] });
    if (path.includes("/catalog/")) return Response.json({ items: [], fields: [] });
    if (!schedules) return new Response(null, { status: 503 });
    return Response.json({ offers: [], content: [], today: flightToday(), car_transport: false, default_months: 6 });
  }));
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); view.phone = false; });

describe("published ground tickets use the site's existing layouts", () => {
  for (const service of ["bus", "train"] as const) {
    it("carries a " + service + " ticket from the home route to the correct mobile and desktop result", async () => {
      upstream();
      const picks = await loadHomeGroundPicks(service, "all");
      expect(picks.groups).toHaveLength(1);
      const [route] = picks.groups[0].routes;
      expect(route).toMatchObject({ amount: 1500000, currency: "IRT", destination: "مشهد", date: "2099-12-10" });
      const link = new URL(route.href!, "http://localhost");
      expect(link.hash).toBe("#" + service + "-offer-" + ticket(service).id);
      expect(link.searchParams.has("months")).toBe(false);
      const initial = Object.fromEntries(link.searchParams);
      const home = render(h(PhoneRoutes, { service, scope: "domestic", data: picks, error: "", retry() {} }));
      expect(home).toContain("۱٬۵۰۰٬۰۰۰ تومان");
      const results = await loadHomeDiscovery(service, "domestic", initial, true);
      expect(results.total).toBe(1);
      expect(results.cards[0].amounts).toEqual([{ amount: 1500000, currency: "IRT" }]);
      expect(results.cards[0].monthly).toBeUndefined();
      for (const phone of [false, true]) {
        view.phone = phone;
        const html = service === "train"
          ? render(h(TrainBrowser, { catalog: await readTrains(), initial, unavailable: false }))
          : render(h(BusBrowser, { catalog: await readBuses(), initial, unavailable: false, today: flightToday() }));
        expect(html).toContain('id="' + link.hash.slice(1) + '"');
        expect(html).toContain("data-ticket-journey");
        expect(html).toContain("data-ticket-payment");
        expect(html).toContain('href="tel:');
        expect(html).toContain("۱٬۵۰۰٬۰۰۰ تومان");
        expect(html).toContain(service === "train" ? "راه‌آهن مشهد" : "پایانهٔ مشهد");
        expect(html).not.toMatch(/کوپه ۰ تخته|NaN|undefined|invalid date|جمع کل اقساطی/i);
      }
    });
  }

  it("uses the supplied timezone, keeps inquiry-only rail separate, and tolerates a failed dedicated feed", async () => {
    upstream({ scope: "international", origin_timezone: "Europe/Paris", destination_timezone: "Europe/Paris",
      origin: "پاریس", destination_text: "لیون", capacity: 0 }, false);
    const trains = await readTrains();
    expect(trains.offers).toHaveLength(1);
    expect(trains.offers[0]).toMatchObject({ availability: "on_request", adult_quote: null, capacity: null });
    expect((await loadHomeDiscovery("train", "domestic", {}, false)).inventory).toBe(0);
    expect((await loadHomeDiscovery("train", "international", {}, false)).inventory).toBe(1);
    const [bus] = (await readBuses()).offers;
    expect(bus.departure).toEqual("2099-12-10T08:30:00.000Z");
    expect(bus.unit_quote).toBeNull();
    expect((await loadHomeGroundPicks("bus", "international")).groups[0].routes[0].href).toContain("scope=international");
  });

  it("preserves numeric capacity and hides an arrival earlier than departure without discarding the ticket", async () => {
    upstream({ capacity: "6", arrival: "08:00" });
    expect((await readBuses()).offers[0]).toMatchObject({ capacity: 6, arrival: null, duration_minutes: null });
    expect((await readTrains()).offers[0]).toMatchObject({ capacity: 6, arrival: "", duration_minutes: 0 });
  });

  it("never revives a closed or past ticket or invents a departure in an invalid zone", async () => {
    for (const fields of [{ availability: "closed" }, { departure: "2019-01-02" }, { origin_timezone: "invalid" }]) {
      upstream(fields);
      expect((await readBuses()).offers).toEqual([]);
      expect((await readTrains()).offers).toEqual([]);
    }
  });
});
