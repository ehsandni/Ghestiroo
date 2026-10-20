import { paymentQuery, storedPaymentChoice } from "./payment-choice";
/** Preferences never authorize money: checkout obtains a new server quote. */
export function checkoutPath(requestId: unknown, mode?: "installments" | "cash"): string {
  if (typeof requestId !== "string" || !/^[a-f0-9]{32}$/.test(requestId)) {
    throw new Error("شناسهٔ درخواست معتبر دریافت نشد؛ دوباره تلاش کنید.");
  }
  const choice = storedPaymentChoice();
  return `/checkout/${requestId}${choice ? `?${paymentQuery({...choice, mode: mode || choice.mode})}` : mode === "cash" ? "?payment_mode=cash" : ""}`;
}
