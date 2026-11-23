import { forwardDelivery } from "../avina-proxy";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const result = await forwardDelivery(request, "catalog-delivery", 4 * 1024 * 1024, 8000);
  if (!result.ok) return new Response(null, { status: result.status, headers });
  const receipt = await result.json().catch(() => null);
  if (receipt?.accepted !== true || !Number.isSafeInteger(receipt.revision)) {
    return new Response(null, { status: 502, headers });
  }
  return Response.json({ accepted: true, revision: receipt.revision }, { headers });
}
