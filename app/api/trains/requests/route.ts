import { railBridge } from "@/app/trains/api-bridge";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  return railBridge(request, true);
}
