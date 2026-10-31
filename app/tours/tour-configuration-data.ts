import "server-only";
import { publicJsonEncoder } from "@/lib/public-json-response";
import { isTourIdentifier, parseTourConfiguration, parseTourQuote, type TourConfiguration } from "@/lib/tour-configuration";
import { datedConfigurationSchema, datedQuoteSchema, partySchema, type DatedConfiguration } from "@/lib/dated-tour";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
type ValidatedReply = { etag: string; body: string; size: number; expires: number };
const validated = new Map<string, ValidatedReply>();
let validatedBytes = 0;
const MAX_VALIDATED_BYTES = 16 * 1024 * 1024;
function forget(key: string) {
  const previous = validated.get(key);
  if (previous) validatedBytes -= previous.size;
  validated.delete(key);
}
function knownReply(key: string) {
  const item = validated.get(key);
  if (!item) return;
  if (item.expires <= Date.now()) { forget(key); return; }
  validated.delete(key); validated.set(key, item);
  return item;
}
function remember(key: string, etag: string, body: string) {
  const size = Buffer.byteLength(body);
  forget(key);
  if (size > MAX_VALIDATED_BYTES) return;
  validated.set(key, { etag, body, size, expires: Date.now() + 60_000 });
  validatedBytes += size;
  while (validated.size > 128 || validatedBytes > MAX_VALIDATED_BYTES) forget(validated.keys().next().value!);
}
export const tourReply = (detail: string, status: number, code?: string) => Response.json({ detail, ...(code ? { code } : {}) }, { status, headers });

/** Public proxy never forwards session headers, credentials or unrecognized query parameters. */
export async function readTourPublicResponse(id: string, kind: "configuration" | "quote", search = new URLSearchParams(), acceptEncoding = "") {
  const jsonReply = (body: string) => publicJsonEncoder.response(body, acceptEncoding, headers);
  if (!isTourIdentifier(id)) return tourReply("تور موردنظر پیدا نشد.", 404);
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return tourReply("تنظیمات و قیمت این تور هنوز منتشر نشده است.", 503);
  let requestKey: string | undefined;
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
    const key = url.toString();
    requestKey = key;
    const known = knownReply(key);
    const response = await fetch(url, { headers:{Accept:"application/json", ...(known ? { "If-None-Match": known.etag } : {})}, cache: "no-store", signal: AbortSignal.timeout(8000), redirect: "error" });
    if (response.status === 304) {
      if (known && response.headers.get("etag") === known.etag) return jsonReply(known.body);
      forget(key);
      return tourReply("دریافت اطلاعات معتبر تور انجام نشد. دوباره تلاش کنید.", 503);
    }
    const payload: unknown = await response.json();
    if (!response.ok) {
      forget(key);
      if (![400, 404, 409, 410, 422, 429].includes(response.status)) return tourReply("دریافت اطلاعات تور موقتاً انجام نشد. دوباره تلاش کنید.", 503);
      const detail = payload && typeof payload === "object" && "detail" in payload && typeof payload.detail === "string"
        ? payload.detail.slice(0, 1000) : "اطلاعات سفر تغییر کرده است؛ انتخاب‌ها را دوباره بررسی کنید.";
      return tourReply(detail, response.status);
    }
    const dated = kind === "configuration" ? datedConfigurationSchema.safeParse(payload) : datedQuoteSchema.safeParse(payload);
    const parsed = dated.success ? dated.data : kind === "configuration" ? parseTourConfiguration(payload) : parseTourQuote(payload);
    if (!parsed || ("id" in parsed ? parsed.id : parsed.tour_id) !== id) { forget(key); return tourReply("دریافت اطلاعات معتبر تور انجام نشد. دوباره تلاش کنید.", 503); }
    const body = JSON.stringify(parsed);
    const etag = response.headers.get("etag");
    if (etag && /^"[a-f0-9]{64}"$/.test(etag)) remember(key, etag, body); else forget(key);
    return jsonReply(body);
  } catch {
    if (requestKey) forget(requestKey);
    return tourReply("ارتباط با اطلاعات تور برقرار نشد. دوباره تلاش کنید.", 503);
  }
}

export async function loadTourConfiguration(id: string): Promise<{ configuration: TourConfiguration | DatedConfiguration | null; unavailable: boolean }> {
  const response = await readTourPublicResponse(id, "configuration");
  return response.ok ? { configuration: await response.json() as TourConfiguration | DatedConfiguration, unavailable: false }
    : { configuration: null, unavailable: response.status !== 404 && response.status !== 410 };
}
