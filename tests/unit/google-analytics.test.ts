import { expect, test } from "vitest";
import { analyticsPage, analyticsHost, analyticsReferrer, analyticsContact, analyticsInteraction } from "../../lib/google-analytics";

test("analytics allowlists public pages and never customer or unknown paths", () => {
  expect(analyticsPage("/hotels?email=private@example.com#token")).toEqual({ path: "/hotels", section: "hotels" });
  expect(analyticsPage("/tours/" + "a".repeat(32))?.section).toBe("tours");
  for (const path of ["/account", "/dashboard/requests", "/checkout/" + "a".repeat(32), "/flights/abc/passengers", "/tours/private@example.com", "/unknown", "/admin", "/login"]) expect(analyticsPage(path)).toBeNull();
  expect(analyticsHost("ghestiroo.ir")).toBe(true);
  expect(analyticsHost("localhost")).toBe(false);
  expect(analyticsHost("ghestiroo.ir.evil.test")).toBe(false);
});

test("referrers and contact methods cannot include personal fields", () => {
  expect(analyticsReferrer("https://www.google.com/search?q=private+name")).toBe("https://www.google.com/");
  expect(analyticsReferrer("https://ghestiroo.ir/dashboard?token=secret")).toBe("");
  expect(analyticsReferrer("javascript:alert(1)")).toBe("");
  expect(analyticsContact("mailto:person@example.com?body=private")).toBe("email");
  expect(analyticsContact("tel:+989123456789")).toBe("phone");
  expect(analyticsContact("https://wa.me/989123456789?text=secret")).toBe("whatsapp");
  expect(analyticsContact("https://wa.me.evil.test/private")).toBeNull();
});

test("only known non-financial events and enum fields reach GA", () => {
  expect(analyticsInteraction({ event: "search_submitted", product: "tour", scope: "domestic", destination: "private", email: "private@example.com" })).toEqual({ event: "search_submitted", params: { product: "tour", travel_scope: "domestic" } });
  expect(analyticsInteraction({ event: "purchase", value: 1000000 })).toBeNull();
  expect(analyticsInteraction({ event: "search_started", product: "private@example.com" })).toEqual({ event: "search_started", params: {} });
});
