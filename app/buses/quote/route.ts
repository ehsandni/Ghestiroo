import { busBridge } from "../bridge";
export const runtime = "nodejs";
export async function POST(request: Request) { return busBridge(request, false); }
