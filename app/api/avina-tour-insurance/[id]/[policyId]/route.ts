import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { tourApplicationPattern } from "@/lib/avina-tour-application";
import { tourApplicationRequest, tourApplicationsEnabled } from "@/lib/avina-tour-application-server";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; policyId: string }> }) {
  const { id, policyId } = await params;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if (!tourApplicationsEnabled() || !tourApplicationPattern.test(id) || !uuid.test(policyId)) notFound();
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const result = await tourApplicationRequest(user.id, `/${id}/insurance/${policyId}`).catch(() => null);
  if (!result?.ok || result.headers.get("Content-Type") !== "application/pdf") notFound();
  return new Response(result.body, { headers: {
    "Cache-Control": "private, no-store", "Content-Type": "application/pdf",
    "Content-Disposition": 'attachment; filename="tour-insurance.pdf"', "X-Content-Type-Options": "nosniff",
  } });
}
