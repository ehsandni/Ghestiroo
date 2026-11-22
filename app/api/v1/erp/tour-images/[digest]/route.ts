const digestPattern = /^[a-f0-9]{64}$/;
const avinaUpload = /^https:\/\/avinaofficial\.ir\/api\/v1\/master-data\/hotel-images\/[a-f0-9]{64}\.webp$/;
const adalyaPhoto = /^https:\/\/www\.adalyahotels\.com\/media\/[a-zA-Z0-9_./-]+\.(?:jpe?g|png|webp)$/i;
const maxBytes = 6 * 1024 * 1024;

export async function GET(_request: Request, { params }: { params: Promise<{ digest: string }> }) {
  const { digest } = await params;
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin || !digestPattern.test(digest)) return new Response(null, { status: 404 });
  try {
    const signal = AbortSignal.timeout(10_000);
    const item = await fetch(new URL("/internal/avina/tour-images/" + digest, origin), { cache: "no-store", signal });
    if (!item.ok) return new Response(null, { status: item.status === 404 ? 404 : 502 });
    const { url } = await item.json() as { url: string };
    if (typeof url !== "string" || !(avinaUpload.test(url) || adalyaPhoto.test(url) && !url.includes(".."))) {
      return new Response(null, { status: 404 });
    }
    const photo = await fetch(url, { redirect: "error", signal, cache: "no-store" });
    const contentType = photo.headers.get("content-type")?.split(";")[0] ?? "";
    if (!photo.ok || !photo.body || !["image/webp", "image/jpeg", "image/png"].includes(contentType)
      || Number(photo.headers.get("content-length")) > maxBytes) {
      return new Response(null, { status: 502 });
    }
    const reader = photo.body.getReader();
    const parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        return new Response(null, { status: 502 });
      }
      parts.push(value);
    }
    return new Response(Buffer.concat(parts, size), { headers: {
      "Content-Type": contentType, "X-Content-Type-Options": "nosniff",
      "Content-Length": String(size),
      "Cache-Control": "public, max-age=60",
    } });
  } catch {
    return new Response(null, { status: 502 });
  }
}
