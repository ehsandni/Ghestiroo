import { NextResponse } from "next/server";
import { loadContactDetails } from "@/lib/contact-details-data";

export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json(await loadContactDetails(), { headers: { "Cache-Control": "no-store" } });
}
