import { readTourPublicResponse } from "@/app/tours/tour-configuration-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return readTourPublicResponse(id, "configuration");
}
