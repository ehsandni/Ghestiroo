import { getCurrentUser } from "@/lib/auth";
import { getProfile } from "@/app/account/profile-repository";
import { getProfileCompletion } from "@/app/account/profile-model";
import { storedBirthDate } from "@/app/account/birth-date-calendar";

const keyPattern = "[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}";
const orderPath = new RegExp(`^${keyPattern}$`);
const resumePath = new RegExp(`^${keyPattern}/resume$`);
const json = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
type Context = { params: Promise<{ action: string[] }> };

async function handle(request: Request, context: Context) {
  const path = (await context.params).action.join("/");
  const write = request.method === "POST";
  if (process.env.AVINA_FLIGHT_ORDERS_ENABLED !== "true") return json({ detail: "ثبت سفارش آوینا در دسترس نیست." }, 503);
  if (write ? !["review", "confirm"].includes(path) && !resumePath.test(path) : path !== "recent" && !orderPath.test(path)) {
    return json({ detail: "مسیر سفارش پیدا نشد." }, 404);
  }
  if (write) {
    const allowed = (process.env.AUTH_ALLOWED_ORIGINS || new URL(request.url).origin).split(",").map(value => value.trim());
    if (!allowed.includes(request.headers.get("origin") || "")) return json({ detail: "مبدأ درخواست معتبر نیست." }, 403);
  }
  try {
    const user = await getCurrentUser();
    if (!user) return json({ detail: "برای پیگیری سفارش وارد حساب خودت شو." }, 401);
    const origin = process.env.ADMIN_API_ORIGIN;
    const secret = process.env.ADMIN_BRIDGE_SECRET;
    if (!origin || !secret) return json({ detail: "اتصال سفارش آوینا تنظیم نشده است." }, 503);
    let body: string | undefined;
    if (path === "review" || path === "confirm") {
      const profile = await getProfile(user.id);
      const birthDate = storedBirthDate(profile.birthDate);
      if (!getProfileCompletion(profile).isComplete || !birthDate || !user.firstName || !user.lastName) {
        return json({ detail: "اطلاعات پروفایل را کامل کن." }, 403);
      }
      if (!request.headers.get("content-type")?.startsWith("application/json") || !request.body) {
        return json({ detail: "اطلاعات سفارش معتبر نیست." }, 415);
      }
      const chunks: Uint8Array[] = [];
      let bytes = 0;
      const reader = request.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          if (bytes > 32_768) {
            await reader.cancel();
            return json({ detail: "حجم اطلاعات سفارش بیش از حد مجاز است." }, 413);
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      let input;
      try { input = JSON.parse(Buffer.concat(chunks, bytes).toString("utf8")); }
      catch { return json({ detail: "اطلاعات سفارش معتبر نیست." }, 422); }
      if (!input || typeof input !== "object" || Array.isArray(input)) return json({ detail: "اطلاعات سفارش معتبر نیست." }, 422);
      const selection = { ...(input.couponCode !== undefined ? {couponCode:input.couponCode} : {}), offerId: input.offerId, counts: input.counts, passengers: input.passengers };
      body = JSON.stringify(path === "review" ? selection : {
        ...selection, key: input.key, quoteToken: input.quoteToken,
        buyer: { firstName: user.firstName, lastName: user.lastName, birthDate: birthDate.toISOString().slice(0, 10), nationalId: profile.nationalId },
      });
    }
    const upstream = await fetch(new URL(`/internal/avina/orders${path === "recent" ? "" : "/" + path}`, origin), {
      method: request.method, body, headers: {
        "Authorization": `Bearer ${secret}`, "X-Customer-Id": user.id, "Content-Type": "application/json",
      }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(50_000),
    });
    return json(await upstream.json(), upstream.status);
  } catch {
    return json({ detail: "پاسخ آوینا کامل نشد. وضعیت همین سفارش را بررسی کن." }, 503);
  }
}

export const GET = handle;
export const POST = handle;
