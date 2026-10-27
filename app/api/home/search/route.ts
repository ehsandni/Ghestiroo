import { NextResponse } from "next/server";
import { homeServices, type HomeService } from "@/lib/home-discovery";
import { loadHomeServiceSearchData } from "@/lib/home-service-search-data";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const service = new URL(request.url).searchParams.get("service");
  const headers = { "Cache-Control": "no-store" };
  if (!homeServices.includes(service as HomeService)) {
    return NextResponse.json({ error: "خدمت نامعتبر است." }, { status: 400, headers });
  }
  try {
    return NextResponse.json(await loadHomeServiceSearchData(service as HomeService), { headers });
  } catch {
    return NextResponse.json({ error: "دریافت گزینه‌های جست‌وجو انجام نشد. دوباره تلاش کنید." }, { status: 503, headers });
  }
}
