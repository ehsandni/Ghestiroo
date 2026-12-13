import { NextResponse } from "next/server";
import { accountName } from "@/lib/account-name";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
  try {
    const user = await getCurrentUser();
    return NextResponse.json({ user: user ? { name: accountName(user.name) } : null }, { headers });
  } catch {
    return NextResponse.json({ user: null }, { status: 503, headers });
  }
}
