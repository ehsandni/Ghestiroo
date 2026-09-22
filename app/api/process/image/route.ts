import { NextResponse } from "next/server";
import { join } from "node:path";
import { getCurrentUser } from "@/lib/auth";
import { readOutput, runProcessor, withTemporaryFile } from "@/lib/python-runner";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!await getCurrentUser()) return NextResponse.json({ error: "ابتدا وارد حساب شوید." }, { status: 401 });
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > 8 * 1024 * 1024) return NextResponse.json({ error: "یک تصویر تا ۸ مگابایت ارسال کنید." }, { status: 400 });
  if (!file.type.startsWith("image/")) return NextResponse.json({ error: "فایل باید تصویر باشد." }, { status: 400 });
  try {
    const webp = await withTemporaryFile("image", new Uint8Array(await file.arrayBuffer()), async (inputPath, directory) => {
      const outputPath = join(directory, "optimized.webp");
      await runProcessor(["optimize-image", inputPath, outputPath]);
      return readOutput(outputPath);
    });
    return new NextResponse(webp, { headers: { "Content-Type": "image/webp", "Content-Disposition": "attachment; filename=optimized.webp" } });
  } catch {
    return NextResponse.json({ error: "بهینه‌سازی تصویر ناموفق بود." }, { status: 422 });
  }
}
