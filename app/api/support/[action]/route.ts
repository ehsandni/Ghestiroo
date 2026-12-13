export const runtime = "nodejs";

const bodyLimit = 2048;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const reply = (status: number) => new Response(null, { status, headers });

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (action !== "event" && action !== "lead") return reply(404);
  const allowed = (process.env.AUTH_ALLOWED_ORIGINS ?? new URL(request.url).origin).split(",").map(origin => origin.trim());
  const origin = request.headers.get("origin");
  if (!origin || !allowed.includes(origin) || request.headers.get("sec-fetch-site") === "cross-site") return reply(403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(415);
  if (Number(request.headers.get("content-length")) > bodyLimit) return reply(413);
  const backend = process.env.ADMIN_API_ORIGIN;
  const secret = process.env.ADMIN_BRIDGE_SECRET;
  if (!backend || !secret || secret.length < 32) return reply(503);
  const reader = request.body?.getReader();
  if (!reader) return reply(422);
  try {
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > bodyLimit) { await reader.cancel(); return reply(413); }
      chunks.push(value);
    }
    const response = await fetch(new URL(`/internal/support/${action}`, backend), {
      method: "POST",
      headers: { "Content-Type": "application/json", authorization: `Bearer ${secret}` },
      body: Buffer.concat(chunks, length),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return reply([413, 422, 429].includes(response.status) ? response.status : 503);
    if (action === "lead") return reply(204);
    const result = await response.json();
    if (typeof result?.token !== "string" || !/^[a-f0-9]{32}\.[0-9]{10}\.[a-f0-9]{64}$/.test(result.token)) return reply(503);
    return Response.json({ token: result.token }, { headers });
  } catch {
    return reply(503);
  } finally {
    reader.releaseLock();
  }
}
