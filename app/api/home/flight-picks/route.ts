import { NextResponse } from "next/server";
import { loadHomeFlightPicks } from "@/lib/home-flight-picks-data";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const value = new URL(request.url).searchParams.get("scope");
  const scope = value === "domestic" || value === "all" ? value : "international";
  try {
    return NextResponse.json(await loadHomeFlightPicks(scope), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "دریافت پروازهای منتخب فعلاً ممکن نیست. دوباره تلاش کنید." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
