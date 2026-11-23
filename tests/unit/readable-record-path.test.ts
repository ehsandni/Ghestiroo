import { describe, expect, it } from "vitest";
import { isReadableRecordPath, recordId, recordPath } from "@/lib/readable-record-path";
import { safePurchaseReturn } from "@/lib/purchase-return";

describe("readable public links", () => {
  const id = "cf2d5780b50e4483aeda7258e4d381e0";

  it("prefers the English name and preserves the native ID", () => {
    const path = recordPath("hotels", id, "هتل نمونه", "Sample Hôtel / Resort");
    expect(path).toBe(`/hotels/sample-hotel-resort--${id}`);
    expect(recordId(path.split("/")[2])).toBe(id);
    expect(recordId(id)).toBe(id);
    expect(recordId(`previous-name--${id}`)).toBe(id);
    expect(recordPath("hotels", `${id}9`, "هتل نمونه", "Sample Hôtel / Resort")).not.toBe(path);
  });

  it("preserves the Persian name in a safe tour booking return path", () => {
    const avina = `avina-${id}`;
    const path = recordPath("tours", avina, "تور آنتالیا");
    expect(decodeURIComponent(path)).toBe(`/tours/تور-آنتالیا--${avina}`);
    expect(recordId(decodeURIComponent(path.split("/")[2]))).toBe(avina);
    expect(safePurchaseReturn(`${path}?travelers=2&token=secret#choose-tour`)).toBe(`${path}?travelers=2#choose-tour`);
  });

  it("resolves either form of the Persian city segment returned by a proxy", () => {
    const segment = `%D9%82%D8%B4%D9%85--${id}`;
    expect(recordPath("destinations/cities", id, "قشم")).toBe(`/destinations/cities/${segment}`);
    expect(recordId(segment)).toBe(id);
    expect(recordId(`قشم--${id}`)).toBe(id);
    expect(recordId(`${"%D9%82".repeat(72)}--${id}`)).toBe(id);
  });

  it("does not accept a foreign path, invalid escape, or mismatched receipt ID", () => {
    expect(isReadableRecordPath(`//elsewhere.test/hotels/example--${id}`, "hotels", id)).toBe(false);
    expect(isReadableRecordPath(`/hotels/%2Fexample--${id}`, "hotels", id)).toBe(false);
    expect(isReadableRecordPath(`/hotels/example--${id}`, "hotels", "another-id")).toBe(false);
    expect(isReadableRecordPath(`/hotels/example--${id}`, "hotels", id)).toBe(true);
    expect(recordId("a/b")).toBeUndefined();
    expect(recordId(`example%2Fpart--${id}`)).toBeUndefined();
    expect(recordId(`example%5cpart--${id}`)).toBeUndefined();
    expect(recordId(`example%252fpart--${id}`)).toBeUndefined();
    expect(recordId(`%25D9%2582%D8%B4%D9%85--${id}`)).toBeUndefined();
    expect(recordId(`%D9%ZZ--${id}`)).toBeUndefined();
  });
});
