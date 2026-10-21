import { NextResponse } from "next/server";
import { homeServices, type HomeService } from "@/lib/home-discovery";
import { loadHomeDiscovery } from "@/lib/home-discovery-data";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const service = params.get("service") || "tour";
  if (!homeServices.includes(service as HomeService)) return NextResponse.json({ error: "خدمت نامعتبر است." }, { status: 400 });
  const query = Object.fromEntries([...params].slice(0, 60).map(([key, value]) => [key, value.slice(0, 200)]));
  delete query.service;
  delete query.searched;
  try {
    const data = await loadHomeDiscovery(service as HomeService, params.get("scope") === "domestic" ? "domestic" : "international", query, params.get("searched") === "1");
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "دریافت اطلاعات این بخش موقتاً ممکن نیست. دوباره تلاش کنید." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
