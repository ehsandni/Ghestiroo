import "server-only";
import { getCurrentUser } from "@/lib/auth";
import { getProfile } from "@/app/account/profile-repository";
import { getProfileCompletion } from "@/app/account/profile-model";
const reply = (detail: string, status: number, code?: string) =>
  Response.json(
    { detail, code },
    { status, headers: { "Cache-Control": "no-store" } },
  );
export async function railBridge(request: Request, intake = false) {
  const origins = (
    process.env.AUTH_ALLOWED_ORIGINS || new URL(request.url).origin
  )
    .split(",")
    .map((s) => s.trim());
  if (!origins.includes(request.headers.get("origin") || ""))
    return reply("مبدأ درخواست معتبر نیست.", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return reply("قالب اطلاعات معتبر نیست.", 415);
  try {
    const user = intake ? await getCurrentUser() : null;
    if (intake && !user)
      return reply("برای ثبت درخواست وارد حساب خود شوید.", 401);
    if (user && !getProfileCompletion(await getProfile(user.id)).isComplete)
      return reply(
        "اطلاعات پروفایل حساب را کامل کنید.",
        403,
        "PROFILE_REQUIRED",
      );
    const reader = request.body?.getReader();
    if (!reader) return reply("اطلاعات ارسال نشده است.", 400);
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > 65536) {
          await reader.cancel();
          return reply("حجم اطلاعات بیشتر از حد مجاز است.", 413);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const body = Buffer.concat(chunks);
    try {
      const parsed: unknown = JSON.parse(body.toString("utf8"));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        return reply("اطلاعات معتبر نیست.", 400);
    } catch {
      return reply("اطلاعات معتبر نیست.", 400);
    }
    const origin = process.env.ADMIN_API_ORIGIN,
      secret = process.env.ADMIN_BRIDGE_SECRET;
    if (!origin || (intake && !secret))
      return reply("ارتباط با خدمات قطار موقتاً در دسترس نیست.", 503);
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    if (user) {
      headers.authorization = `Bearer ${secret}`;
      headers["x-customer-id"] = user.id;
    }
    const response = await fetch(
      new URL(
        intake ? "/internal/customer/train-requests" : "/internal/trains/quote",
        origin,
      ),
      {
        method: "POST",
        headers,
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );
    return new Response(response.body, {
      status: response.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return reply(
      "ارتباط کامل نشد؛ اطلاعات فرم را نگه دارید و دوباره تلاش کنید.",
      503,
    );
  }
}
