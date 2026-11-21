export type AvinaOrder = { id: string; route: string; status: string; contractNumber?: string; paymentStatus: "paid" | "unpaid" };

export function avinaOrderStatus(status: string) {
  return ({
    pending: "در انتظار تأیید ثبت",
    rejected: "انتخاب یا نرخ تغییر کرده است",
    DRAFT: "پیش‌نویس",
    CANCELLED: "لغو شده",
    PENDING_CONFIRMATION: "در انتظار تأیید قرارداد",
    CONFIRMED: "قرارداد تأیید شده",
    SENT_TO_RESERVATIONS: "ارسال شده به رزرواسیون",
    IN_PROGRESS: "در حال پیگیری",
    COMPLETED: "قرارداد تکمیل شده",
  } as Record<string, string>)[status] || "وضعیت در آوینا در حال بررسی است";
}

export function avinaMoney(amount: string, currency: string) {
  const [whole, fraction] = amount.split(".");
  const digits = new Intl.NumberFormat("fa-IR", { useGrouping: false });
  const decimals = fraction ? "٫" + Array.from(fraction, digit => digits.format(Number(digit))).join("") : "";
  const labels: Record<string, string> = { IRT: "تومان", IRR: "ریال", USD: "دلار", EUR: "یورو" };
  return `${BigInt(whole).toLocaleString("fa-IR")}${decimals} ${labels[currency] || currency}`;
}
