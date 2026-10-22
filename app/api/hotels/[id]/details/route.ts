export const dynamic = "force-dynamic";
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return Response.json({ detail: "هتل معتبر نیست." }, { status: 400 });
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return Response.json({ detail: "دریافت اطلاعات هتل موقتاً ممکن نیست." }, { status: 503 });
  try {
    const response = await fetch(new URL(`/internal/hotels/${id}/profile`, origin), { cache: "no-store", signal: AbortSignal.timeout(15000) });
    return new Response(response.body, { status: response.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return Response.json({ detail: "ارتباط کامل نشد؛ دوباره تلاش کنید." }, { status: 503 }); }
}
