import { getCurrentUser } from "@/lib/auth";
import { getProfile } from "@/app/account/profile-repository";
import { getProfileCompletion } from "@/app/account/profile-model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function forwardRequest(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ detail: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  const { path } = await context.params;
  const allowed = (request.method === "GET" && (["cases", "requests"].includes(path.join("/")) || /^files\/[a-f0-9]{32}$/.test(path.join("/")) || /^requests\/[a-f0-9]{32}\/checkout$/.test(path.join("/")))) ||
    (request.method === "POST" && (/^cases\/[a-f0-9]{32}\/(payment|guarantee|accept|passengers|gateway|demo-deposit)$/.test(path.join("/")) || /^requests(?:\/[a-f0-9]{32}\/(message|confirm))?$/.test(path.join("/"))));
  if (!allowed) return Response.json({ detail: "مسیر معتبر نیست." }, { status: 404 });
  if (request.method === "POST") {
    const origin = request.headers.get("origin");
    const origins = (process.env.AUTH_ALLOWED_ORIGINS || new URL(request.url).origin).split(",").map(x => x.trim());
    if (!origin || !origins.includes(origin)) return Response.json({ detail: "مبدأ درخواست معتبر نیست." }, { status: 403 });
    if (Number(request.headers.get("content-length") || 0) > 10 * 1024 * 1024) return Response.json({ detail: "فایل بیش از حد بزرگ است." }, { status: 413 });
  }
  const backend = process.env.ADMIN_API_ORIGIN;
  const secret = process.env.ADMIN_BRIDGE_SECRET;
  if (!backend || !secret) return Response.json({ detail: "اتصال بخش مالی هنوز تنظیم نشده است." }, { status: 503 });
  const headers: Record<string, string> = { authorization: `Bearer ${secret}`, "x-customer-id": user.id, accept: "application/json" };
  if (request.headers.get("content-type")) headers["content-type"] = request.headers.get("content-type")!;
  try {
    const body = request.method === "POST" ? await request.arrayBuffer() : undefined;
    if (body && body.byteLength > 10 * 1024 * 1024) return Response.json({ detail: "حداکثر حجم درخواست ۱۰ مگابایت است." }, { status: 413 });
    let purchase = Boolean(body && (/^cases\/[a-f0-9]{32}\/(?:passengers|accept)$/.test(path.join("/")) || /^requests\/[a-f0-9]{32}\/confirm$/.test(path.join("/"))));
    if (body && path.join("/") === "requests") {
      try {
        const form = await new Request(request.url, { method: "POST", headers: { "Content-Type": request.headers.get("content-type") || "" }, body }).formData();
        purchase = form.get("kind") !== "support";
      } catch { return Response.json({ detail: "اطلاعات درخواست معتبر نیست." }, { status: 400 }); }
    }
    if (purchase && !getProfileCompletion(await getProfile(user.id)).isComplete) return Response.json({ detail: "ابتدا اطلاعات حساب خود را تکمیل کنید.", code: "PROFILE_REQUIRED" }, { status: 403, headers: { "Cache-Control": "no-store" } });
    const target = new URL(`${backend}/internal/customer/${path.join("/")}`);
    if (request.method === "GET" && path.at(-1) === "checkout") {
      const mode = new URL(request.url).searchParams.get("payment_mode");
      if (mode !== null) {
        if (!["cash", "installments"].includes(mode)) return Response.json({ detail: "روش پرداخت معتبر نیست." }, { status: 400 });
        target.searchParams.set("payment_mode", mode);
      }
      const search = new URL(request.url).searchParams;
      const amount = search.get("deposit_amount");
      if (amount !== null) {
        if (search.getAll("deposit_amount").length !== 1 || !/^[1-9]\d{0,12}$/.test(amount) || Number(amount) > 9_000_000_000_000) return Response.json({ detail: "مبلغ پیش‌پرداخت معتبر نیست." }, { status: 400 });
        target.searchParams.set("deposit_amount", amount);
      }
      const percent = search.get("deposit_percent");
      if (percent !== null) {
        if (!/^(?:[3-8]\d|90)$/.test(percent)) return Response.json({ detail: "پیش‌پرداخت باید بین ۳۰ تا ۹۰ درصد باشد." }, { status: 400 });
        target.searchParams.set("deposit_percent", percent);
      }
    }
    const response = await fetch(target, { method: request.method, headers, body, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(30000) });
    const isFile = request.method === "GET" && path[0] === "files" && response.ok;
    if (!isFile && !response.headers.get("content-type")?.includes("application/json")) return Response.json({ detail: "پاسخ بخش خرید معتبر نیست؛ دوباره تلاش کنید." }, { status: response.status === 413 ? 413 : 502, headers: { "Cache-Control": "no-store" } });
    const outgoing = new Headers({ "Content-Type": response.headers.get("content-type") || "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    const disposition = response.headers.get("content-disposition");
    if (disposition) outgoing.set("Content-Disposition", disposition);
    return new Response(response.body, { status: response.status, headers: outgoing });
  } catch { return Response.json({ detail: "ارتباط با واحد مالی موقتاً در دسترس نیست؛ دوباره تلاش کنید." }, { status: 503 }); }
}

async function forward(request: Request, context: { params: Promise<{ path: string[] }> }) {
  try { return await forwardRequest(request, context); }
  catch { return Response.json({ detail: "ارتباط با بخش خرید موقتاً در دسترس نیست؛ دوباره تلاش کنید." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}

export const GET = forward;
export const POST = forward;
