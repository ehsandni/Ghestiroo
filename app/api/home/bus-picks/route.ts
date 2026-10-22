import { NextResponse } from "next/server";
import { loadHomeGroundPicks } from "@/lib/home-ground-picks-data";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const scope = new URL(request.url).searchParams.get("scope") === "domestic" ? "domestic" : "international";
  try {
    return NextResponse.json(await loadHomeGroundPicks("bus", scope), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "دریافت مسیرهای منتخب اتوبوس فعلاً ممکن نیست. دوباره تلاش کنید." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
