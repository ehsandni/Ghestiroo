import { describe, expect, it } from "vitest";
import { checkoutPath } from "@/lib/checkout-path";

describe("shared purchase checkout navigation", () => {
  it("only creates a local path for a persisted request", () => {
    expect(checkoutPath("a".repeat(32))).toBe(`/checkout/${"a".repeat(32)}`);
  });
  it.each([undefined, null, "", "javascript:alert(1)", "//example.org", "../admin", "a/b", "a".repeat(33)])("rejects unsafe or absent request ID %s", id => {
    expect(() => checkoutPath(id)).toThrow();
  });
});
