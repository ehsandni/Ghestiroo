import { getCurrentUser } from "@/lib/auth";
import { getProfile } from "@/app/account/profile-repository";
import { getProfileCompletion } from "@/app/account/profile-model";
const reply = (detail: string, status: number) => Response.json({ detail }, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request) {
  const allowed = (process.env.AUTH_ALLOWED_ORIGINS ?? new URL(request.url).origin).split(",").map(value => value.trim());
  if (!allowed.includes(request.headers.get("origin") || "")) return reply("مبدأ درخواست معتبر نیست.", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply("قالب درخواست معتبر نیست.", 415);
  try {
    const user = await getCurrentUser();
    if (!user) return reply("برای ثبت درخواست وارد حساب شوید.", 401);
    if (!getProfileCompletion(await getProfile(user.id)).isComplete) return reply("اطلاعات پروفایل را کامل کنید.", 403);
    const reader = request.body?.getReader();
    if (!reader) return reply("اطلاعات ارسال نشده است.", 400);
    let size = 0; const chunks: Uint8Array[] = [];
    try {
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.length;
        if (size > 8192) { await reader.cancel(); return reply("حجم درخواست بیش از حد مجاز است.", 413); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const body = Buffer.concat(chunks);
    try { JSON.parse(body.toString("utf8")); } catch { return reply("درخواست معتبر نیست.", 400); }
    const origin = process.env.ADMIN_API_ORIGIN, secret = process.env.ADMIN_BRIDGE_SECRET;
    if (!origin || !secret) return reply("ثبت درخواست موقتاً در دسترس نیست.", 503);
    const response = await fetch(new URL("/internal/customer/hotel-requests", origin), { method: "POST", body, cache: "no-store", signal: AbortSignal.timeout(15000), headers: { "content-type": "application/json", authorization: `Bearer ${secret}`, "x-customer-id": user.id } });
    return new Response(response.body, { status: response.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return reply("ارتباط کامل نشد؛ دوباره تلاش کنید.", 503); }
}
