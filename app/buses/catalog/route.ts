import { readBuses } from "../data";
export const dynamic = "force-dynamic";
export async function GET() {
  try { return Response.json(await readBuses(),{headers:{"Cache-Control":"no-store"}}); }
  catch { return Response.json({detail:"دریافت سرویس‌ها کامل نشد."},{status:503}); }
}
