const operations = new Set(["inventory", "context", "read", "receipt", "draft", "publish", "update", "rollback"]);
const limit = 1024 * 1024;
const headers = { "cache-control": "no-store" };

export async function POST(request: Request, { params }: { params: Promise<{ operation: string }> }) {
  const { operation } = await params;
  if (!operations.has(operation)) return new Response(null, { status: 404, headers });
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return new Response(null, { status: 503, headers });
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return new Response(null, { status: 401, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json") || !request.body) {
    return new Response(null, { status: 415, headers });
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        return new Response(null, { status: 413, headers });
      }
      chunks.push(value);
    }
    const result = await fetch(new URL(`/internal/seo/${operation}`, origin), {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000),
      headers: { authorization, accept: "application/json", "content-type": "application/json" },
      body: Buffer.concat(chunks, length),
    });
    return new Response(result.body, { status: result.status, headers: { ...headers, "content-type": "application/json" } });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
