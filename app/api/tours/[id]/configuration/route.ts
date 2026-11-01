import { readTourPublicResponse } from "@/app/tours/tour-configuration-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return readTourPublicResponse(id, "configuration", new URLSearchParams(), request.headers.get("accept-encoding") || "");
}
