const limit = 4 * 1024 * 1024;

export async function POST(request: Request) {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return new Response(null, { status: 503 });
  const timestamp = request.headers.get("x-erp-timestamp") || "";
  const signature = request.headers.get("x-erp-signature") || "";
  if (!/^[0-9]{10}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signature)) {
    return new Response(null, { status: 401 });
  }
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300) {
    return new Response(null, { status: 401 });
  }
  if (Number(request.headers.get("content-length")) > limit) return new Response(null, { status: 413 });
  if (!request.body) return new Response(null, { status: 422 });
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
        return new Response(null, { status: 413 });
      }
      chunks.push(value);
    }
    const result = await fetch(new URL("/internal/avina/catalog-delivery", origin), {
      method: "POST",
      body: Buffer.concat(chunks, length),
      headers: { "content-type": "application/json", "x-erp-timestamp": timestamp, "x-erp-signature": signature },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!result.ok) return new Response(null, { status: result.status, headers: { "Cache-Control": "no-store" } });
    const receipt = await result.json();
    if (receipt?.accepted !== true || !Number.isSafeInteger(receipt.revision)) return new Response(null, { status: 502 });
    return Response.json({ accepted: true, revision: receipt.revision }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
