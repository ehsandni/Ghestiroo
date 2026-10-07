export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-f0-9]{32}$/.test(id)) return new Response(null, { status: 404 });
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return new Response(null, { status: 503 });
  try {
    const response = await fetch(new URL(`/internal/public-files/${id}`, origin), { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) return new Response(null, { status: response.status === 404 ? 404 : 503 });
    return new Response(response.body, { headers: { "Content-Type": response.headers.get("content-type") || "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" } });
  } catch { return new Response(null, { status: 503 }); }
}
