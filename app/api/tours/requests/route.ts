import { getCurrentUser } from "@/lib/auth";
import { getProfile } from "@/app/account/profile-repository";
import { getProfileCompletion } from "@/app/account/profile-model";
import { parseTourRequest } from "@/lib/tour-configuration";
import { tourReply } from "@/app/tours/tour-configuration-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origins = (process.env.AUTH_ALLOWED_ORIGINS || new URL(request.url).origin).split(",").map(value => value.trim());
  if (!origins.includes(request.headers.get("origin") || "")) return tourReply("مبدأ درخواست معتبر نیست.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return tourReply("قالب اطلاعات معتبر نیست.", 415);
  try {
    const user = await getCurrentUser();
    if (!user) return tourReply("برای ثبت درخواست تور وارد حساب خود شوید.", 401);
    if (!getProfileCompletion(await getProfile(user.id)).isComplete) return tourReply("ابتدا اطلاعات پروفایل حساب خود را کامل کنید.", 403, "PROFILE_REQUIRED");
    const reader = request.body?.getReader();
    if (!reader) return tourReply("اطلاعات سفر ارسال نشده است.", 400);
    const chunks: Uint8Array[] = []; let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        length += value.byteLength;
        if (length > 32_768) { await reader.cancel(); return tourReply("حجم اطلاعات بیشتر از حد مجاز است.", 413); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    let input: unknown;
    try { input = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return tourReply("اطلاعات سفر معتبر نیست.", 400); }
    const payload = parseTourRequest(input);
    if (!payload) return tourReply("انتخاب‌های سفر یا تأیید قیمت معتبر نیست. قیمت را دوباره دریافت کنید.", 400);
    const origin = process.env.ADMIN_API_ORIGIN, secret = process.env.ADMIN_BRIDGE_SECRET;
    if (!origin || !secret) return tourReply("ثبت درخواست موقتاً در دسترس نیست. دوباره تلاش کنید.", 503);
    const response = await fetch(new URL("/internal/customer/tour-requests", origin), {
      method: "POST", headers: { authorization: `Bearer ${secret}`, "x-customer-id": user.id, "content-type": "application/json" },
      body: JSON.stringify(payload), cache: "no-store", signal: AbortSignal.timeout(30_000), redirect: "error",
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      if (![400, 401, 403, 404, 409, 410, 422, 429].includes(response.status)) return tourReply("ثبت درخواست موقتاً در دسترس نیست. دوباره تلاش کنید.", 503);
      const detail = result && typeof result === "object" && "detail" in result && typeof result.detail === "string"
        ? result.detail.slice(0, 1000) : "ثبت درخواست انجام نشد. انتخاب‌های سفر را بررسی و دوباره تلاش کنید.";
      return tourReply(detail, response.status);
    }
    if (!result || typeof result !== "object" || !("ok" in result) || result.ok !== true || !("id" in result)
      || typeof result.id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(result.id)) return tourReply("تأیید ثبت درخواست دریافت نشد. دوباره تلاش کنید.", 503);
    return Response.json({ ok: true, id: result.id }, { status: response.status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return tourReply("ارتباط کامل نشد؛ انتخاب‌های سفر را نگه دارید و دوباره تلاش کنید.", 503); }
}
