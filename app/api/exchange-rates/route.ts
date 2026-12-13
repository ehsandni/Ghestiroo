export const dynamic = "force-dynamic";
export async function GET() {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return Response.json({ rates: {}, updated_at: "" }, { status: 503 });
  try {
    const response = await fetch(new URL("/api/public/exchange-rates", origin), { cache: "no-store", signal: AbortSignal.timeout(8000), redirect: "error" });
    if (!response.ok) throw new Error("rates unavailable");
    const data = await response.json();
    const rates: Record<string, number> = {};
    for (const currency of ["USD", "EUR", "TRY"]) if (Number.isSafeInteger(data.rates?.[currency]) && data.rates[currency] > 0 && data.rates[currency] <= 1_000_000_000) rates[currency] = data.rates[currency];
    return Response.json({ rates, updated_at: String(data.updated_at || "").slice(0, 64) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return Response.json({ rates: {}, updated_at: "" }, { status: 503 }); }
}
