export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host && new URL(origin).host !== request.headers.get("host")) return new Response(null,{status:403});
  const max = 8 * 1024 * 1024;
  const reader = request.body?.getReader();
  if (!reader) return new Response(null,{status:400});
  const chunks: ArrayBuffer[] = [];
  let size = 0;
  while (true) {
    const {value,done} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel(); return new Response(null,{status:413}); }
    chunks.push(Uint8Array.from(value).buffer);
  }
  const response = await fetch(new URL("/internal/recruitment/applications",process.env.ADMIN_API_ORIGIN),{
    method:"POST",headers:{"content-type":request.headers.get("content-type") ?? ""},body:new Blob(chunks),signal:AbortSignal.timeout(60000)
  });
  return new Response(null,{status:response.status});
}
