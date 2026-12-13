import "server-only";

export async function readAuthBody(request: Request): Promise<unknown> {
  const origin = request.headers.get("origin");
  // Standalone Docker servers see their internal hostname/port in request.url.
  // Trust only explicitly configured browser origins, never forwarded headers.
  const allowedOrigins = process.env.AUTH_ALLOWED_ORIGINS === undefined
    ? [new URL(request.url).origin]
    : process.env.AUTH_ALLOWED_ORIGINS.split(",").map((value) => value.trim());
  if (origin && !allowedOrigins.includes(origin)) throw new Error("BAD_ORIGIN");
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
    case "OTP_COOLDOWN": return { message: "برای ارسال دوبارهٔ کد، باید دو دقیقه از پیامک قبلی گذشته باشد.", status: 429 };
    case "OTP_LIMIT": return { message: "تعداد تلاش‌ها زیاد است. کمی بعد دوباره امتحان کنید.", status: 429 };
    case "OTP_EXPIRED": return { message: "مهلت کد تمام شده است. کد تازه بگیرید.", status: 410 };
    case "OTP_INVALID": return { message: "کد واردشده درست نیست.", status: 400 };
    case "SMS_NOT_CONFIGURED": return { message: "ارسال پیامک هنوز فعال نشده است.", status: 503 };
    case "USER_REPOSITORY_UNAVAILABLE": return { message: "دسترسی به حساب‌ها موقتاً ممکن نیست. کمی بعد دوباره تلاش کنید.", status: 503 };
    case "USER_VERSION_CONFLICT": return { message: "اطلاعات امنیتی حساب تغییر کرده است؛ دوباره وارد شوید.", status: 409 };
    case "REGISTRATION_NAMES_REQUIRED": return { message: "نام و نام خانوادگی جداگانه لازم است؛ ثبت‌نام را دوباره از ابتدا انجام دهید.", status: 400 };
    case "SMS_PROVIDER_UNAVAILABLE": return { message: "سرویس پیامک در دسترس نیست. کمی بعد دوباره تلاش کنید.", status: 503 };
    case "SMS_PROVIDER_REJECTED": return { message: "ارسال کد تأیید انجام نشد. کمی بعد دوباره تلاش کنید.", status: 502 };
    default: return { message: "درخواست انجام نشد. دوباره تلاش کنید.", status: 500 };
  }
}
