import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sessionCookie } from "@/lib/auth";

export async function POST() {
  const cookieStore = await cookies();
  cookieStore.delete(sessionCookie.name);
  return NextResponse.json({ ok: true });
}
