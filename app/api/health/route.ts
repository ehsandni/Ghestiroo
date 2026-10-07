import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (process.env.DATABASE_URL || process.env.PGHOST) await getPool().query("SELECT id FROM users LIMIT 0");
    if (process.env.ADMIN_API_ORIGIN) {
      const response = await fetch(`${process.env.ADMIN_API_ORIGIN}/admin/health`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
      if (!response.ok) throw new Error("Backend unavailable");
    }
    return NextResponse.json({ status: "ok", service: "ghestiroo", timestamp: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "unavailable", service: "ghestiroo" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
