import { isReadableRecordPath } from "@/lib/readable-record-path";

const headers = { "Cache-Control": "no-store" };
type ProfileEndpoint = "hotel-profile" | "geography-profile" | "visa-profile";
const profilePaths = {
  "hotel-profile": ["hotels"],
  "geography-profile": ["destinations/countries", "destinations/cities"],
  "visa-profile": ["visas"],
} as const;

export async function forwardDelivery(
  request: Request,
  endpoint: "catalog-delivery" | "profile-withdrawal" | ProfileEndpoint,
  limit: number,
  timeout: number,
): Promise<Response> {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return new Response(null, { status: 503, headers });
  const timestamp = request.headers.get("x-erp-timestamp") || "";
  const signature = request.headers.get("x-erp-signature") || "";
  if (!/^[0-9]{10}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signature)
      || Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300) {
    return new Response(null, { status: 401, headers });
  }
  if (Number(request.headers.get("content-length")) > limit) {
    return new Response(null, { status: 413, headers });
  }
  if (!request.body) return new Response(null, { status: 422, headers });
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        return new Response(null, { status: 413, headers });
      }
      chunks.push(value);
    }
    return await fetch(new URL(`/internal/avina/${endpoint}`, origin), {
      method: "POST",
      body: Buffer.concat(chunks, length),
      headers: {
        "content-type": "application/json",
        "x-erp-timestamp": timestamp,
        "x-erp-signature": signature,
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}

export async function publishProfile(request: Request, endpoint: ProfileEndpoint) {
  const result = await forwardDelivery(request, endpoint, endpoint === "geography-profile" ? 4_100_000 : 600_000, 45_000);
  const receipt = await result.json().catch(() => null);
  if (!result.ok) {
    if (typeof receipt?.detail === "string") {
      return Response.json({ detail: receipt.detail }, { status: result.status, headers });
    }
    return new Response(null, { status: result.status, headers });
  }
  if (typeof receipt?.slug !== "string" || !/^[a-f0-9]{32}$/.test(receipt.slug)
      || (endpoint === "hotel-profile" && typeof receipt.identificationCode !== "string")
      || (endpoint === "visa-profile" && typeof receipt.code !== "string")) {
    return new Response(null, { status: 502, headers });
  }
  const path = receipt.urlPath;
  if (path !== undefined && (typeof path !== "string" || !profilePaths[endpoint].some(family =>
    path === `/${family}/${receipt.slug}` || isReadableRecordPath(path, family, receipt.slug)))) {
    return new Response(null, { status: 502, headers });
  }
  return Response.json({
    slug: receipt.slug,
    ...(endpoint === "hotel-profile" ? { identificationCode: receipt.identificationCode } : {}),
    ...(endpoint === "visa-profile" ? { code: receipt.code } : {}),
    ...(path !== undefined ? { urlPath: path } : {}),
  }, { headers });
}
