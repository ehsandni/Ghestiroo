export async function GET(_request: Request, { params }: { params: Promise<{ digest: string }> }) {
  const { digest } = await params;
  if (!/^[0-9a-f]{64}$/.test(digest)) return new Response(null, { status: 404 });
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return new Response(null, { status: 503 });
  try {
    const image = await fetch(new URL(`/internal/avina/airline-logos/${digest}`, origin), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!image.ok) return new Response(null, { status: image.status });
    return new Response(image.body, { headers: {
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=3600",
    } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
