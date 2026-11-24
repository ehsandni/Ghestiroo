import { getCurrentUser } from "@/lib/auth";

function respond(value: unknown, status: number) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function handle(request: Request) {
  if (process.env.AVINA_SUPPORT_SYNC_ENABLED !== "true") return respond(null, 404);
  const user = await getCurrentUser();
  if (!user) return respond({ detail: "ابتدا وارد حساب شوید." }, 401);
  const origin = process.env.ADMIN_API_ORIGIN;
  const secret = process.env.ADMIN_BRIDGE_SECRET;
  if (!origin || !secret) return respond({ detail: "اتصال پشتیبانی برقرار نیست." }, 503);
  let body: Buffer | undefined;
  if (request.method === "POST") {
    const allowed = (process.env.AUTH_ALLOWED_ORIGINS || new URL(request.url).origin).split(",").map(value => value.trim());
    if (!allowed.includes(request.headers.get("origin") || "")) return respond(null, 403);
    if (!request.headers.get("content-type")?.startsWith("application/json") || !request.body)
      return respond(null, 415);
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > 16_384) {
          await reader.cancel();
          return respond(null, 413);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    body = Buffer.concat(chunks, length);
  }
  try {
    const response = await fetch(new URL("/internal/avina/support", origin), {
      method: request.method,
      body: body?.toString("utf8"),
      headers: { Authorization: `Bearer ${secret}`, "X-Customer-Id": user.id, "Content-Type": "application/json" },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30_000),
    });
    return respond(await response.json(), response.status);
  } catch {
    return respond({ detail: "تماس با پشتیبانی برقرار نشد. دوباره تلاش کنید." }, 503);
  }
}

export const GET = handle;
export const POST = handle;
