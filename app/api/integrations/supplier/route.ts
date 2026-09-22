import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ProcessorError, runProcessor } from "@/lib/python-runner";

export const runtime = "nodejs";

export async function GET() {
  if (!await getCurrentUser()) return NextResponse.json({ error: "ابتدا وارد حساب شوید." }, { status: 401 });
  const endpoint = process.env.TRAVEL_SUPPLIER_URL;
  if (!endpoint) return NextResponse.json({ error: "TRAVEL_SUPPLIER_URL تنظیم نشده است." }, { status: 503 });
  try {
    return NextResponse.json(JSON.parse(await runProcessor(["fetch-supplier", endpoint])), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof ProcessorError ? error.status : 502;
    return NextResponse.json({ error: "دریافت اطلاعات تأمین‌کننده ناموفق بود." }, { status });
  }
}
