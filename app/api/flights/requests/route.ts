import { getCurrentUser } from "@/lib/auth";
import { getProfile } from "@/app/account/profile-repository";
import { getProfileCompletion } from "@/app/account/profile-model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (detail: string, status: number, code?: string) => Response.json({ detail, code }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const origins = (process.env.AUTH_ALLOWED_ORIGINS || new URL(request.url).origin).split(",").map(value => value.trim());
  if (!origins.includes(request.headers.get("origin") || "")) return reply("مبدأ درخواست معتبر نیست.", 403);
  try {
    const user = await getCurrentUser();
    if (!user) return reply("برای ثبت اطلاعات مسافران، وارد حساب خودت شو.", 401);
    if (!getProfileCompletion(await getProfile(user.id)).isComplete) return reply("ابتدا اطلاعات پروفایل حساب خودت را کامل کن.", 403, "PROFILE_REQUIRED");
    if (!request.headers.get("content-type")?.startsWith("application/json")) return reply("اطلاعات ارسالی معتبر نیست.", 415);
    const reader = request.body?.getReader();
    if (!reader) return reply("اطلاعات مسافران ارسال نشده است.", 400);
    const chunks: Uint8Array[] = []; let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        length += value.byteLength;
        if (length > 32_768) { await reader.cancel(); return reply("حجم اطلاعات بیشتر از حد مجاز است.", 413); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const body = Buffer.concat(chunks);
    try { JSON.parse(body.toString("utf8")); } catch { return reply("اطلاعات ارسالی معتبر نیست.", 400); }
    const origin = process.env.ADMIN_API_ORIGIN, secret = process.env.ADMIN_BRIDGE_SECRET;
    if (!origin || !secret) return reply("ثبت درخواست موقتاً در دسترس نیست. دوباره تلاش کن.", 503);
    const response = await fetch(`${origin}/internal/customer/flight-requests`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "x-customer-id": user.id, "content-type": "application/json" }, body, cache: "no-store", signal: AbortSignal.timeout(30_000) });
    return new Response(response.body, { status: response.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return reply("ارتباط کامل نشد. اطلاعات فرم را نگه دار و دوباره تلاش کن.", 503); }
}
