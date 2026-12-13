export const PAYMENT_PERIODS = [3, 4, 6, 9, 12] as const;
export type PaymentChoice = { mode: "installments" | "cash"; percent: number; months: number; amount?: number; cash?: number };
export const defaultPaymentChoice: PaymentChoice = { mode: "installments", percent: 30, months: 6 };
export const paymentStorageKey = "ghestiroo-payment-choice-v1";
export function parsePaymentChoice(value: Partial<PaymentChoice>): PaymentChoice {
  return { mode: value.mode === "cash" ? "cash" : "installments", percent: Number.isInteger(value.percent) && value.percent! >= 30 && value.percent! <= 90 ? value.percent! : 30,
    months: PAYMENT_PERIODS.includes(value.months as typeof PAYMENT_PERIODS[number]) ? value.months! : 6,
    ...(Number.isSafeInteger(value.amount) && value.amount! > 0 && value.amount! <= 9_000_000_000_000 && Number.isSafeInteger(value.cash) && value.cash! > 0 && value.cash! <= 9_000_000_000_000 ? {amount:value.amount, cash:value.cash} : {}) };
}
export function storedPaymentChoice(): PaymentChoice | null {
  if (typeof window === "undefined") return null;
  try { const raw = sessionStorage.getItem(paymentStorageKey); return raw ? parsePaymentChoice(JSON.parse(raw)) : null; } catch { return null; }
}
export function paymentQuery(choice: PaymentChoice) {
  return new URLSearchParams({ payment_mode: choice.mode, months: String(choice.months), ...(choice.amount && choice.cash ? {deposit_amount:String(choice.amount),deposit_cash:String(choice.cash)} : {}) }).toString();
}
export function depositBounds(cash: number, upfront = 0) {
  if (![cash, upfront].every(Number.isSafeInteger) || cash <= 0 || cash > 9_000_000_000_000 || upfront < 0 || upfront >= cash) return null;
  const min = Math.max(Number((BigInt(cash) * 30n + 99n) / 100n), upfront);
  const max = Number(BigInt(cash) * 90n / 100n);
  return min <= max ? {min,max} : null;
}
export function parseMoneyInput(value: string): number | null {
  const digits = value.replace(/[۰-۹]/g, c => String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g, c => String(c.charCodeAt(0)-1632)).replace(/[,٬\s]/g, "");
  if (!/^[0-9]{1,13}$/.test(digits)) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) && n <= 9_000_000_000_000 ? n : null;
}
/** Integer half-up arithmetic shared by all price previews. Final prices are revalidated by the server. */
export function paymentEstimate(cash: number, interestBps: number, choice: PaymentChoice, upfront = 0) {
  if (![cash, interestBps, upfront].every(Number.isSafeInteger) || cash <= 0 || upfront < 0 || cash + upfront > 9_000_000_000_000 || interestBps < 0 || interestBps > 10000) return null;
  if (choice.mode === "cash") return { total: cash + upfront, down: cash + upfront, monthly: 0, months: 0 };
  const round = (n: bigint, d: bigint) => Number((2n * n + d) / (2n * d));
  const limits = depositBounds(cash + upfront, upfront);
  if (!limits || !PAYMENT_PERIODS.includes(choice.months as typeof PAYMENT_PERIODS[number])) return null;
  const selected = choice.cash === cash + upfront && choice.amount !== undefined ? choice.amount : limits.min;
  if (!Number.isSafeInteger(selected) || selected < limits.min || selected > limits.max) return null;
  const down = selected - upfront;
  const monthly = round(BigInt(cash - down) * BigInt(10000 + interestBps * choice.months), BigInt(10000 * choice.months));
  const total = down + upfront + monthly * choice.months;
  return Number.isSafeInteger(total) && total <= 9_000_000_000_000 ? { total, down: down + upfront, monthly, months: choice.months } : null;
}

/** Preserve the server's per-traveler rounding until a custom deposit is selected. */
export function quotedPaymentEstimate(cash: number, interestBps: number, choice: PaymentChoice, upfront = 0, quoted?: {total:number;down:number;monthly:number}) {
  const calculated=paymentEstimate(cash,interestBps,choice,upfront);
  if(!calculated || choice.mode==="cash" || (choice.amount!==undefined && choice.cash===cash+upfront) || !quoted) return calculated;
  const bounds=depositBounds(cash+upfront,upfront);
  if(!bounds || !Object.values(quoted).every(Number.isSafeInteger) || quoted.monthly<0 || quoted.down<bounds.min || quoted.down>bounds.max || quoted.total!==quoted.down+quoted.monthly*choice.months || quoted.total>9_000_000_000_000) return calculated;
  return {...quoted,months:choice.months};
}
