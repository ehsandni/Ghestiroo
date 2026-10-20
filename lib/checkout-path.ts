/** Build only local checkout links from the server's persisted request ID. */
export function checkoutPath(requestId: unknown, mode: "installments" | "cash" = "installments"): string {
  if (typeof requestId !== "string" || !/^[a-f0-9]{32}$/.test(requestId)) {
    throw new Error("شناسهٔ درخواست معتبر دریافت نشد؛ دوباره تلاش کنید.");
  }
  return `/checkout/${requestId}${mode === "cash" ? "?payment_mode=cash" : ""}`;
}
