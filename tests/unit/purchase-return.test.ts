import { describe, expect, it } from "vitest";
import { purchaseAccountHref, safeAuthReturn, safePurchaseReturn } from "@/lib/purchase-return";

describe("purchase navigation", () => {
  it.each(["/tours/istanbul-city-shopping", "/hotels?query=%DA%A9%DB%8C%D8%B4", "/flights/flight-1/passengers?travelers=3&adults=1&children=1&infants=1", "/trains/passengers?legs=a%2Cb&adults=2&private=true", "/buses?service=bus-1&return_service=bus-2&outbound=bus-1&trip=round&date=2030-01-10&return_date=2030-01-12&travelers=2&months=9", "/visas", "/dashboard/requests#new-request"])("retains the travel selection: %s", value => {
    expect(safePurchaseReturn(value)).toBe(value);
    const account = purchaseAccountHref(value);
    expect(new URL(account, "https://example.test").searchParams.get("returnTo")).toBe(value);
    expect(safeAuthReturn(account)).toBe(account);
  });
  it.each(["https://outside.test/flights", "//outside.test/flights", "/\\outside.test/flights", "javascript:alert(1)", "/admin", "/api/auth/logout", "/trains/../flights", "/flights\n", ["/hotels"], null, "/tours/" + "a".repeat(101)])("rejects an unsafe return %j", value => {
    expect(safePurchaseReturn(value)).toBeNull();
    expect(purchaseAccountHref(value)).toBe("/account?returnTo=%2Fhome");
  });
  it("never forwards personal fields or credentials in the return URL", () => {
    expect(safePurchaseReturn("/buses?service=one&nationalId=123&password=secret&birth_date=2000-01-01&token=private")).toBe("/buses?service=one");
  });
  it("retains tour filters, without forwarding passenger personal details", () => {
    expect(safePurchaseReturn("/tours?until=2030-01-30&downBudget=3000000&priced=1&available=1&duration=week&direct=1&first_name=private")).toBe("/tours?until=2030-01-30&downBudget=3000000&priced=1&available=1&duration=week&direct=1");
  });
  it("sanitizes nested account destinations and rejects invalid auth redirects", () => {
    expect(safeAuthReturn("/account?returnTo=https%3A%2F%2Fevil.test")).toBeNull();
    expect(safeAuthReturn("/login")).toBeNull();
    expect(safeAuthReturn("/dashboard")).toBe("/dashboard");
  });
});
