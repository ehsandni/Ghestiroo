import { NextResponse } from "next/server";
import { publicJsonEncoder } from "@/lib/public-json-response";
import { publicCatalogKinds, readPublicCatalog, type PublicCatalogKind } from "@/lib/public-catalog";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ kind: string }> }) {
  const { kind } = await context.params;
  if (!publicCatalogKinds.includes(kind as PublicCatalogKind)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const query = new URL(request.url).searchParams;
  const scope = query.get("scope") || "", transport = query.get("transport") || "";
  if ((scope && !["domestic", "international"].includes(scope)) || (transport && !["flight", "train", "bus"].includes(transport))) return NextResponse.json({ error: "Invalid filter" }, { status: 400 });
  try {
    const body = JSON.stringify(await readPublicCatalog(kind as PublicCatalogKind, scope, transport));
    return publicJsonEncoder.response(body, request.headers.get("accept-encoding") || "");
  } catch {
    return NextResponse.json({ error: "اطلاعات خدمات موقتاً در دسترس نیست." }, { status: 503 });
  }
}
