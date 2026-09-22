import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ProcessorError, runProcessor, withTemporaryFile } from "@/lib/python-runner";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!await getCurrentUser()) return NextResponse.json({ error: "ابتدا وارد حساب شوید." }, { status: 401 });
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "یک فایل Excel تا ۵ مگابایت ارسال کنید." }, { status: 400 });
  if (!/\.(xlsx|xlsm)$/i.test(file.name)) return NextResponse.json({ error: "فقط فایل XLSX یا XLSM پذیرفته می‌شود." }, { status: 400 });
  try {
    const summary = await withTemporaryFile("xlsx", new Uint8Array(await file.arrayBuffer()), async (path) => JSON.parse(await runProcessor(["excel-summary", path])));
    return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof ProcessorError ? error.message : "پردازش Excel ناموفق بود." }, { status: 422 });
  }
}
