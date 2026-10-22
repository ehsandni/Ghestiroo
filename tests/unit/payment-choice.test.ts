import { afterEach, describe, expect, it, vi } from "vitest";
import { checkoutPath } from "@/lib/checkout-path";
import { depositBounds, parseMoneyInput, parsePaymentChoice, paymentEstimate } from "@/lib/payment-choice";
afterEach(() => vi.unstubAllGlobals());

describe("payment estimates", () => {
  it("accepts localized amounts and rounds bounds inward, without percentage quantization",()=>{
    expect(parseMoneyInput("۶٬۱۲۳٬۴۵۶")).toBe(6123456);
    expect(parseMoneyInput("٦١٢٣٤٥٦")).toBe(6123456);
    for(const input of ["-1","1.5","1e6","", "9".repeat(30)]) expect(parseMoneyInput(input)).toBeNull();
    expect(depositBounds(101)).toEqual({min:31,max:90});
    const choice={mode:"installments" as const,months:6,percent:30,amount:6_123_456,cash:10_000_000};
    expect(paymentEstimate(choice.cash,600,choice)!.down).toBe(6123456);
    for(const amount of [2_999_999,9_000_001]) expect(paymentEstimate(choice.cash,600,{...choice,amount})).toBeNull();
    expect(paymentEstimate(20_000_000,600,choice)!.down).toBe(6_000_000);
  });
  it("charges interest only on the balance and preserves upfront extras", () => {
    const low = paymentEstimate(10_000_000, 600, { mode: "installments", months: 6, percent: 30, amount:3_045_000, cash:10_150_000 }, 150_000)!;
    const high = paymentEstimate(10_000_000, 600, { mode: "installments", months: 6, percent: 30, amount:9_135_000, cash:10_150_000 }, 150_000)!;
    expect(low.down).toBe(3_045_000);
    expect(high.monthly).toBeLessThan(low.monthly);
    expect(high.total).toBeLessThan(low.total);
    expect(high.total).toBe(high.down + high.monthly * 6);
  });
  it("cash contains no interest or installment", () => {
    expect(paymentEstimate(10_000_000, 600, { mode: "cash", months: 12, percent: 30 }, 150_000)).toEqual({total:10_150_000,down:10_150_000,monthly:0,months:0});
  });
  it("rejects unsafe money and normalizes untrusted preferences", () => {
    expect(paymentEstimate(Number.MAX_SAFE_INTEGER + 1, 600, {mode:"cash",months:6,percent:30})).toBeNull();
    expect(parsePaymentChoice({percent:101,months:99})).toEqual({mode:"installments",percent:30,months:6});
  });
  it("carries preferences into checkout while respecting the explicitly chosen purchase mode", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("sessionStorage", { getItem: () => JSON.stringify({mode:"cash",months:9,percent:30,amount:6_123_456,cash:10_000_000}) });
    expect(checkoutPath("a".repeat(32), "installments")).toBe(`/checkout/${"a".repeat(32)}?payment_mode=installments&months=9&deposit_amount=6123456&deposit_cash=10000000`);
  });
});
