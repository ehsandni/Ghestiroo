import { NextResponse, type NextRequest } from "next/server";
import { recordPath } from "./lib/readable-record-path";

export async function proxy(request: NextRequest) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return NextResponse.next();
  }
  const id = /^\/hotels\/([a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(request.nextUrl.pathname)?.[1];
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!id || !origin) return NextResponse.next();

  try {
    const response = await fetch(new URL(`/internal/hotels/${id}/profile`, origin), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) return NextResponse.next();
    const profile: { id?: string; title?: string; latin_title?: string } = await response.json();
    if (profile.id !== id || !profile.title) return NextResponse.next();
    const canonical = recordPath("hotels", id, profile.title, profile.latin_title);
    if (canonical === `/hotels/${id}`) return NextResponse.next();
    const url = new URL(request.url);
    url.pathname = canonical;
    return NextResponse.redirect(url, 308);
  } catch {
    return NextResponse.next();
  }
}

export const config = { matcher: "/hotels/:id" };
