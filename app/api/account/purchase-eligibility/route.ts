import { checkPurchaseEligibility } from "@/app/account/actions";

export async function GET(request: Request) {
  const sessionOnly = new URL(request.url).searchParams.get("scope") === "session";
  const result = await checkPurchaseEligibility(sessionOnly);
  return Response.json(result, {
    status: result.status === "error" ? 503 : 200,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}
