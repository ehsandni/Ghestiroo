import "server-only";
import { isTourIdentifier, parseTourConfiguration, parseTourQuote, type TourConfiguration } from "@/lib/tour-configuration";
import { datedConfigurationSchema, datedQuoteSchema, partySchema, type DatedConfiguration } from "@/lib/dated-tour";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
export const tourReply = (detail: string, status: number, code?: string) => Response.json({ detail, ...(code ? { code } : {}) }, { status, headers });

/** Public proxy never forwards session headers, credentials or unrecognized query parameters. */
export async function readTourPublicResponse(id: string, kind: "configuration" | "quote", search = new URLSearchParams()) {
  if (!isTourIdentifier(id)) return tourReply("تور موردنظر پیدا نشد.", 404);
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return tourReply("تنظیمات و قیمت این تور هنوز منتشر نشده است.", 503);
  try {
    const url = new URL(`/api/public/tours/${encodeURIComponent(id)}/${kind}`, origin);
    if (kind === "quote") {
      for (const key of ["departure", "transport", "hotel", "months", "travelers"]) {
        const values = search.getAll(key);
        if (values.length !== 1 || values[0].length > 100) return tourReply("انتخاب‌های سفر کامل یا معتبر نیست.", 400);
        url.searchParams.set(key, values[0]);
      }
      if (search.has("deposit_amount")) {
        const amount = search.get("deposit_amount") || "";
        if (search.getAll("deposit_amount").length !== 1 || !/^[1-9]\d{0,12}$/.test(amount) || Number(amount)>9_000_000_000_000) return tourReply("مبلغ پیش‌پرداخت معتبر نیست.", 400);
        url.searchParams.set("deposit_amount", amount);
      }
      if (search.has("deposit_percent")) {
        if (search.getAll("deposit_percent").length !== 1 || !/^(?:[3-8]\d|90)$/.test(search.get("deposit_percent") || "")) return tourReply("پیش‌پرداخت باید بین ۳۰ تا ۹۰ درصد باشد.", 400);
        url.searchParams.set("deposit_percent", search.get("deposit_percent")!);
      }
      if (search.has("party")) {
        if (search.getAll("party").length !== 1 || (search.get("party")?.length || 0)>256) return tourReply("ترکیب مسافران معتبر نیست.",400);
        let result; try { result=partySchema.safeParse(JSON.parse(search.get("party")!)); } catch { return tourReply("ترکیب مسافران معتبر نیست.",400); }
        if (!result.success) return tourReply("ترکیب مسافران معتبر نیست.",400);
        url.searchParams.set("party",JSON.stringify(result.data));
      }
    }
    const response = await fetch(url, { headers:{Accept:"application/json"}, cache: "no-store", signal: AbortSignal.timeout(8000), redirect: "error" });
    const payload: unknown = await response.json();
    if (!response.ok) {
      if (![400, 404, 409, 410, 422, 429].includes(response.status)) return tourReply("دریافت اطلاعات تور موقتاً انجام نشد. دوباره تلاش کنید.", 503);
      const detail = payload && typeof payload === "object" && "detail" in payload && typeof payload.detail === "string"
        ? payload.detail.slice(0, 1000) : "اطلاعات سفر تغییر کرده است؛ انتخاب‌ها را دوباره بررسی کنید.";
      return tourReply(detail, response.status);
    }
    const dated = kind === "configuration" ? datedConfigurationSchema.safeParse(payload) : datedQuoteSchema.safeParse(payload);
    const parsed = dated.success ? dated.data : kind === "configuration" ? parseTourConfiguration(payload) : parseTourQuote(payload);
    if (!parsed || ("id" in parsed ? parsed.id : parsed.tour_id) !== id) return tourReply("دریافت اطلاعات معتبر تور انجام نشد. دوباره تلاش کنید.", 503);
    return Response.json(parsed, { headers });
  } catch { return tourReply("ارتباط با اطلاعات تور برقرار نشد. دوباره تلاش کنید.", 503); }
}

export async function loadTourConfiguration(id: string): Promise<{ configuration: TourConfiguration | DatedConfiguration | null; unavailable: boolean }> {
  const response = await readTourPublicResponse(id, "configuration");
  return response.ok ? { configuration: await response.json() as TourConfiguration | DatedConfiguration, unavailable: false }
    : { configuration: null, unavailable: response.status !== 404 && response.status !== 410 };
}
