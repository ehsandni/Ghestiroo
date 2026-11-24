export const dynamic = "force-dynamic";

export async function GET() {
  const origin = process.env.ADMIN_API_ORIGIN;
  const options = { headers: { "Cache-Control": "no-store" } };
  if (origin) {
    try {
      const response = await fetch(
        new URL("/api/public/avina-exchange-rates", origin),
        { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) },
      );
      if (response.ok) return Response.json(await response.json(), options);
    } catch {
      // The rate source is unavailable. No synthetic rates are returned.
    }
  }
  return Response.json(
    { detail: "نرخ فروش ارز آوینا در دسترس نیست." },
    { ...options, status: 503 },
  );
}
