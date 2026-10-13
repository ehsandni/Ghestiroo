import { getCurrentUser } from "@/lib/auth";
import { travelViewSchema } from "@/lib/travel-view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const reply = (status: number) => new Response(null, { status, headers });

export async function POST(request: Request) {
  const allowed = (process.env.AUTH_ALLOWED_ORIGINS ?? new URL(request.url).origin).split(",").map(value => value.trim());
  if (!allowed.includes(request.headers.get("origin") || "") || request.headers.get("sec-fetch-site") === "cross-site") return reply(403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(415);
  if (Number(request.headers.get("content-length") || 0) > 4096) return reply(413);
  try {
    const user = await getCurrentUser();
    // Public pages remain public; anonymous visits aren't collected or queued for a later login.
    if (!user) return reply(204);
    const reader = request.body?.getReader();
    if (!reader) return reply(400);
    let size = 0;
    const chunks: Uint8Array[] = [];
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 4096) { await reader.cancel(); return reply(413); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    let body: unknown;
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply(400); }
    const parsed = travelViewSchema.safeParse(body);
    if (!parsed.success) return reply(400);
    const backend = process.env.ADMIN_API_ORIGIN, secret = process.env.ADMIN_BRIDGE_SECRET;
    if (!backend || !secret) return reply(503);
    const response = await fetch(new URL("/internal/customer/browsing-history", backend), {
      method: "POST",
      headers: { "Content-Type": "application/json", authorization: `Bearer ${secret}`,
        "x-customer-id": user.id, "x-customer-session-version": String(user.sessionVersion ?? 0) },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    // Do not expose internal diagnostics or any other user's data through this write-only endpoint.
    return reply(response.ok ? 204 : [400, 401, 404, 422, 429].includes(response.status) ? response.status : 503);
  } catch { return reply(503); }
}
