import { getCurrentUser } from "@/lib/auth";
import { tourApplicationBuyer, tourApplicationRequest, tourApplicationsEnabled } from "@/lib/avina-tour-application-server";

function json(value: unknown, status: number) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (!tourApplicationsEnabled() || !["review", "confirm"].includes(action)) return json({ detail: "مسیر درخواست تور پیدا نشد." }, 404);
  const allowed = (process.env.AUTH_ALLOWED_ORIGINS || new URL(request.url).origin).split(",").map(value => value.trim());
  if (!allowed.includes(request.headers.get("origin") || "")) return json({ detail: "مبدأ درخواست معتبر نیست." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json") || !request.body) return json({ detail: "اطلاعات درخواست معتبر نیست." }, 415);
  try {
    const user = await getCurrentUser();
    if (!user) return json({ detail: "برای ثبت درخواست ابتدا وارد حساب خود شوید." }, 401);
    const buyer = await tourApplicationBuyer(user);
    if (!buyer) return json({ detail: "اطلاعات خریدار را در حساب کاربری کامل کنید." }, 403);
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 94_000) {
          await reader.cancel();
          return json({ detail: "حجم اطلاعات درخواست از حد مجاز بیشتر است." }, 413);
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    let input;
    try { input = JSON.parse(Buffer.concat(chunks, bytes).toString("utf8")); }
    catch { return json({ detail: "اطلاعات درخواست معتبر نیست." }, 422); }
    const allowedFields = action === "confirm" ? ["publicationId", "passengers", "rooms", "key", "quoteToken"] : ["publicationId", "passengers", "rooms"];
    allowedFields.push("couponCode");
    if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !allowedFields.includes(key))) {
      return json({ detail: "اطلاعات درخواست معتبر نیست." }, 422);
    }
    const upstream = await tourApplicationRequest(user.id, `/${action}`, { ...input, buyer });
    return json(await upstream.json(), upstream.status);
  } catch { return json({ detail: "پاسخ درخواست تور کامل نشد. همان درخواست را دوباره پیگیری کنید." }, 503); }
}
