import "server-only";

function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const firstHeaderValue = (name: string) => request.headers.get(name)?.split(",", 1)[0]?.trim();
  const host = firstHeaderValue("x-forwarded-host") || request.headers.get("host");
  const protocol = firstHeaderValue("x-forwarded-proto") || url.protocol.slice(0, -1);

  if (!host || (protocol !== "http" && protocol !== "https")) return url.origin;

  try {
    return new URL(`${protocol}://${host}`).origin;
  } catch {
    return url.origin;
  }
}

export async function readAuthBody(request: Request): Promise<unknown> {
  const origin = request.headers.get("origin");
  if (origin) {
    let originValue: string;
    try {
      originValue = new URL(origin).origin;
    } catch {
      throw new Error("BAD_ORIGIN");
    }
    if (originValue !== requestOrigin(request)) throw new Error("BAD_ORIGIN");
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new Error("BAD_BODY");
  const raw = await request.text();
  if (raw.length > 8192) throw new Error("BAD_BODY");
  try { return JSON.parse(raw) as unknown; }
  catch { throw new Error("BAD_BODY"); }
}

export function authError(error: unknown): { message: string; status: number } {
  const code = error instanceof Error ? error.message : "";
  switch (code) {
    case "BAD_ORIGIN": return { message: "درخواست از این مبدأ پذیرفته نشد.", status: 403 };
    case "BAD_BODY": return { message: "اطلاعات ارسالی معتبر نیست.", status: 400 };
    case "EMAIL_EXISTS": return { message: "برای این ایمیل حسابی وجود دارد.", status: 409 };
    case "PHONE_EXISTS": return { message: "برای این شماره حسابی وجود دارد.", status: 409 };
    case "OTP_COOLDOWN": return { message: "برای ارسال دوباره کد، یک دقیقه صبر کنید.", status: 429 };
    case "OTP_LIMIT": return { message: "تعداد تلاش‌ها زیاد است. کمی بعد دوباره امتحان کنید.", status: 429 };
    case "OTP_EXPIRED": return { message: "مهلت کد تمام شده است. کد تازه بگیرید.", status: 410 };
    case "OTP_INVALID": return { message: "کد واردشده درست نیست.", status: 400 };
    case "SMS_NOT_CONFIGURED": return { message: "ارسال پیامک هنوز فعال نشده است.", status: 503 };
    case "SMS_PROVIDER_UNAVAILABLE": return { message: "سرویس پیامک موقتاً در دسترس نیست. کمی بعد دوباره امتحان کنید.", status: 503 };
    case "SMS_PROVIDER_REJECTED": return { message: "ارسال پیامک انجام نشد. کمی بعد دوباره امتحان کنید.", status: 502 };
    default: return { message: "درخواست انجام نشد. دوباره تلاش کنید.", status: 500 };
  }
}
